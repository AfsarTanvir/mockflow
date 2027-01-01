import { DateTime } from 'luxon';
import db from '@adonisjs/lucid/services/db';
import { Exception } from '@adonisjs/core/exceptions';
import Profile from '../models/profile.js';
import ProfileMetadata from '../models/profile_metadata.js';
import CompanyMetadata from '../models/company_metadata.js';
import Company from '../models/company.js';
import type { ProfileRole, ProfileVisibility } from '../models/profile.js';
import type { ProfileLink, ProfilePreferences } from '../models/profile_metadata.js';
import { cleanupForInactiveProfile } from './team_membership_service.js';
import * as AvatarService from './avatar_service.js';
import { ROLE_RANK } from './role_rank.js';
import * as cache from './cache_service.js';
import type User from '../models/user.js';
import type { TransactionClientContract } from '@adonisjs/lucid/types/database';
import type { MultipartFile } from '@adonisjs/core/bodyparser';

export interface UpdateProfileInput {
  displayName?: string;
  avatarUrl?: string | null;
  visibility?: ProfileVisibility;
  jobTitle?: string | null;
  department?: string | null;
  phone?: string | null;
  bio?: string | null;
  links?: ProfileLink[];
  preferences?: ProfilePreferences;
}

/**
 * Edit profile core fields + metadata in one tx.
 * Caller is expected to have validated the actor either IS the target
 * or has admin+ permissions.
 */
export async function updateProfile(
  profileId: string,
  input: UpdateProfileInput
): Promise<Profile> {
  let previousAvatar: string | null = null;
  const profile = await db.transaction(async (trx) => {
    const found = await Profile.find(profileId, { client: trx });
    if (!found) throw new Exception('Profile not found', { status: 404 });

    found.useTransaction(trx);
    if (input.displayName !== undefined) found.displayName = input.displayName;
    if (input.avatarUrl !== undefined && input.avatarUrl !== found.avatarUrl) {
      previousAvatar = found.avatarUrl;
      found.avatarUrl = input.avatarUrl;
    }
    if (input.visibility !== undefined) found.visibility = input.visibility;
    await found.save();

    const metadata = await ProfileMetadata.find(found.id, { client: trx });
    if (metadata) {
      metadata.useTransaction(trx);
      if (input.jobTitle !== undefined) metadata.jobTitle = input.jobTitle;
      if (input.department !== undefined) metadata.department = input.department;
      if (input.phone !== undefined) metadata.phone = input.phone;
      if (input.bio !== undefined) metadata.bio = input.bio;
      if (input.links !== undefined) metadata.links = input.links;
      if (input.preferences !== undefined) metadata.preferences = input.preferences;
      await metadata.save();
    }

    return found;
  });

  // Clean up the previous upload (if local) once the change is committed.
  if (previousAvatar) await AvatarService.deleteIfUnused(previousAvatar);
  return profile;
}

/** Replace a profile's avatar with a freshly uploaded image. */
export async function setAvatarFromUpload(
  profileId: string,
  file: MultipartFile,
  baseUrl: string
): Promise<Profile> {
  const profile = await Profile.find(profileId);
  if (!profile) throw new Exception('Profile not found', { status: 404 });

  const url = await AvatarService.storeUpload(file, baseUrl);
  const previous = profile.avatarUrl;
  profile.avatarUrl = url;
  await profile.save();
  await AvatarService.deleteIfUnused(previous);
  return profile;
}

/**
 * Make a user an active member of a company, in one transaction with `alongside`.
 *
 * - Already active or suspended here → 409.
 * - Previously left/removed (inactive) → the same profile row is reactivated
 *   with the new role; display name/avatar are NOT re-snapshotted.
 * - Otherwise a new profile is created, snapshotting the user's name/avatar.
 * The company roster counter moves in the same transaction.
 */
export async function join(
  companyId: string,
  user: User,
  role: Exclude<ProfileRole, 'owner'>,
  alongside?: (trx: TransactionClientContract) => Promise<void>
): Promise<Profile> {
  let profile: Profile;
  try {
    profile = await db.transaction(async (trx) => {
      const existing = await Profile.query({ client: trx })
        .where('user_id', user.id)
        .where('company_id', companyId)
        .forUpdate()
        .first();

      if (existing && existing.status !== 'inactive') {
        throw new Exception(
          existing.status === 'suspended'
            ? 'Your membership of this company is suspended. Ask an admin to reactivate it.'
            : 'You are already a member of this company',
          { status: 409, code: 'E_ALREADY_MEMBER' }
        );
      }

      let member: Profile;
      if (existing) {
        // Rejoin: same row, prior customisation preserved.
        existing.useTransaction(trx);
        existing.role = role;
        existing.status = 'active';
        existing.leftAt = null;
        if (!existing.joinedAt) existing.joinedAt = DateTime.now();
        await existing.save();
        member = existing;
      } else {
        member = await Profile.create(
          {
            userId: user.id,
            companyId,
            // Snapshot — never falls back to user.* at read time
            displayName: user.name,
            avatarUrl: user.avatarUrl,
            role,
            status: 'active',
            visibility: 'company_member_only',
            joinedAt: DateTime.now(),
          },
          { client: trx }
        );
        await ProfileMetadata.create(
          { profileId: member.id, links: [], preferences: {} },
          { client: trx }
        );
      }

      await CompanyMetadata.query({ client: trx })
        .where('company_id', companyId)
        .increment('total_member', 1);

      await alongside?.(trx);
      return member;
    });
  } catch (error) {
    // Two requests at once: the (user_id, company_id) unique index rejects the second insert.
    if ((error as { code?: string }).code === '23505') {
      throw new Exception('You are already a member of this company', {
        status: 409,
        code: 'E_ALREADY_MEMBER',
      });
    }
    throw error;
  }

  await dropCompanyView(companyId);

  return profile;
}

/**
 * Change another profile's role. Admin+ only, and the actor must outrank both
 * the target's current role AND the target role being assigned. Owner role can
 * never be assigned via this path — use transferOwnership instead.
 */
export async function changeRole(
  targetProfileId: string,
  actorProfile: Profile,
  newRole: ProfileRole
): Promise<Profile> {
  if (newRole === 'owner') {
    throw new Exception('Use transferOwnership to assign the owner role', { status: 422 });
  }
  if (ROLE_RANK[actorProfile.role] < ROLE_RANK.admin) {
    throw new Exception('Only admin or owner can change roles', { status: 403 });
  }
  // Nobody can change their own role — prevents self-demotion (and self-promotion).
  // Owners must use transferOwnership to step down.
  if (actorProfile.id === targetProfileId) {
    throw new Exception('You cannot change your own role', { status: 403 });
  }

  const target = await Profile.find(targetProfileId);
  if (!target) throw new Exception('Profile not found', { status: 404 });
  if (target.companyId !== actorProfile.companyId) {
    throw new Exception('Profile is in a different company', { status: 403 });
  }
  if (target.role === 'owner') {
    throw new Exception('Cannot demote the owner directly. Use transferOwnership.', {
      status: 422,
    });
  }
  if (ROLE_RANK[actorProfile.role] <= ROLE_RANK[target.role]) {
    throw new Exception('You can only change roles below your own', { status: 403 });
  }
  if (ROLE_RANK[actorProfile.role] <= ROLE_RANK[newRole]) {
    throw new Exception('You can only assign roles below your own', { status: 403 });
  }

  target.role = newRole;
  await target.save();
  return target;
}

export async function suspendProfile(targetProfileId: string, actor: Profile): Promise<Profile> {
  if (ROLE_RANK[actor.role] < ROLE_RANK.admin) {
    throw new Exception('Only admin or owner can suspend profiles', { status: 403 });
  }
  // Nobody suspends themselves. Self-leave goes through setInactive(reason='left').
  if (actor.id === targetProfileId) {
    throw new Exception('You cannot suspend yourself', { status: 403 });
  }
  const target = await Profile.find(targetProfileId);
  if (!target) throw new Exception('Profile not found', { status: 404 });
  if (target.companyId !== actor.companyId) {
    throw new Exception('Profile is in a different company', { status: 403 });
  }
  if (target.role === 'owner') {
    throw new Exception('Cannot suspend the owner', { status: 422 });
  }
  if (ROLE_RANK[actor.role] <= ROLE_RANK[target.role]) {
    throw new Exception('Cannot suspend a profile at or above your role', { status: 403 });
  }
  if (target.status === 'inactive') {
    throw new Exception('This person is not in the company any more', { status: 422 });
  }
  target.status = 'suspended';
  await target.save();
  return target;
}

export async function reactivateProfile(targetProfileId: string, actor: Profile): Promise<Profile> {
  if (ROLE_RANK[actor.role] < ROLE_RANK.admin) {
    throw new Exception('Only admin or owner can reactivate profiles', { status: 403 });
  }
  const target = await Profile.find(targetProfileId);
  if (!target) throw new Exception('Profile not found', { status: 404 });
  if (target.companyId !== actor.companyId) {
    throw new Exception('Profile is in a different company', { status: 403 });
  }
  if (ROLE_RANK[actor.role] <= ROLE_RANK[target.role]) {
    throw new Exception('Cannot reactivate a profile at or above your role', { status: 403 });
  }

  return rejoin(target);
}

/**
 * Write a new status together with the company's member count: everyone who isn't
 * 'inactive' counts, so a suspended member still does. The row is locked, so two requests
 * at once can't count the same person twice. Who may do this is the caller's business.
 */
async function setMembership(target: Profile, status: 'active' | 'inactive'): Promise<Profile> {
  await db.transaction(async (trx) => {
    const now = await Profile.query({ client: trx })
      .where('id', target.id)
      .forUpdate()
      .firstOrFail();
    const counted = now.status !== 'inactive';

    target.useTransaction(trx);
    target.status = status;
    if (status === 'inactive') {
      target.leftAt = DateTime.now();
    } else {
      target.leftAt = null;
      target.joinedAt ??= DateTime.now();
    }
    await target.save();
    // Out of every team too, with those teams' counts.
    if (status === 'inactive') await cleanupForInactiveProfile(target.id, trx);

    const change = Number(status !== 'inactive') - Number(counted);
    if (change) {
      await CompanyMetadata.query({ client: trx })
        .where('company_id', target.companyId)
        .increment('total_member', change);
    }
  });
  await dropCompanyView(target.companyId);
  return target;
}

/** The cached company carries total_member: drop it once the change is committed. */
async function dropCompanyView(companyId: string) {
  const company = await Company.find(companyId);
  if (company) await cache.invalidateCompany(company.slug);
}

/** Back in the company. Name and picture stay as the person left them. */
export const rejoin = (target: Profile) => setMembership(target, 'active');
/** Out of the company and its teams. */
export const leave = (target: Profile) => setMembership(target, 'inactive');

/**
 * Self-leave OR admin-remove. Both flip status to 'inactive', stamp left_at and take the
 * profile out of its teams.
 */
export async function setInactive(
  targetProfileId: string,
  actor: Profile,
  reason: 'left' | 'removed' = 'removed'
): Promise<Profile> {
  const target = await Profile.find(targetProfileId);
  if (!target) throw new Exception('Profile not found', { status: 404 });
  if (target.companyId !== actor.companyId) {
    throw new Exception('Profile is in a different company', { status: 403 });
  }

  if (reason === 'left') {
    // Self-leave: actor must be the target. Owner cannot self-leave — transfer first.
    if (actor.id !== target.id) {
      throw new Exception('Use removed reason when acting on another profile', { status: 403 });
    }
    if (target.role === 'owner') {
      throw new Exception('Owner must transfer ownership before leaving', { status: 422 });
    }
  } else {
    // Removed by admin/owner: actor must outrank the target.
    if (ROLE_RANK[actor.role] < ROLE_RANK.admin) {
      throw new Exception('Only admin or owner can remove profiles', { status: 403 });
    }
    if (target.role === 'owner') {
      throw new Exception('Cannot remove the owner', { status: 422 });
    }
    if (ROLE_RANK[actor.role] <= ROLE_RANK[target.role]) {
      throw new Exception('Cannot remove a profile at or above your role', { status: 403 });
    }
  }

  return leave(target);
}
