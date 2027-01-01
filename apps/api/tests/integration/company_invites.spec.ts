import { test } from '@japa/runner';
import { DateTime } from 'luxon';
import testUtils from '@adonisjs/core/services/test_utils';
import CompanyInvite from '#models/company_invite';
import CompanyMetadata from '#models/company_metadata';
import Profile, { type ProfileRole } from '#models/profile';
import ProfileMetadata from '#models/profile_metadata';
import User from '#models/user';
import * as AuthService from '#services/auth_service';
import * as CompanyInviteService from '#services/company_invite_service';
import * as CompanyService from '#services/company_service';
import * as InviteService from '#services/invite_service';
import { startApi } from '../helpers/api_server.js';

/**
 * People join a company by accepting an invite. Pins who may invite whom, that an invite says nothing
 * about who has an account, and that the member count stays in step.
 */
test.group('company invites', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction());

  let n = 0;
  const uniq = () => `${Date.now()}-${(n += 1)}`;

  const makeUser = (email = `ci-${uniq()}@test.local`, emailVerified = true) =>
    User.create({ name: `U ${uniq()}`, email, password: 'secret12345', emailVerified });

  async function seedCompany() {
    const user = await makeUser();
    const { company, profile: owner } = await CompanyService.createCompany(user.id, {
      name: `Co ${uniq()}`,
    });
    const invite = (email: string, role?: 'admin' | 'member' | 'viewer', by: Profile = owner) =>
      CompanyInviteService.invite(company.id, by, 'Owner', { email, role });
    return { company, owner, user, invite };
  }

  async function addProfile(companyId: string, role: ProfileRole) {
    const user = await makeUser();
    return Profile.create({
      userId: user.id,
      companyId,
      displayName: user.name,
      avatarUrl: null,
      role,
      status: 'active',
      visibility: 'company_member_only',
      joinedAt: DateTime.now(),
    });
  }

  const totalMember = async (id: string) => (await CompanyMetadata.findOrFail(id)).totalMember;

  test('nobody joins before they accept', async ({ assert }) => {
    const { company, invite } = await seedCompany();
    const user = await makeUser();
    const sent = await invite(user.email.toUpperCase());

    assert.equal(sent.role, 'member');
    assert.isNull(await Profile.findBy('user_id', user.id));
    assert.equal(await totalMember(company.id), 1);

    const [pending] = await InviteService.listPendingForUser(user);
    assert.equal(pending?.kind, 'company');
    const shown = await InviteService.getByToken(sent.token);
    assert.deepEqual(shown.kind === 'company' && shown.company.slug, company.slug);

    assert.deepEqual(await InviteService.accept(sent.token, user), { companySlug: company.slug });
    const profile = await Profile.findByOrFail('user_id', user.id);
    assert.deepEqual(
      [profile.role, profile.status, profile.displayName],
      ['member', 'active', user.name]
    );
    assert.isNotNull(await ProfileMetadata.find(profile.id));
    assert.equal(await totalMember(company.id), 2);
    await assert.rejects(() => InviteService.accept(sent.token, user), /used or withdrawn/);
  });

  test('the answer is the same with and without an account', async ({ assert }) => {
    const { invite } = await seedCompany();
    const known = await invite((await makeUser()).email);
    const unknown = await invite(`nobody-${uniq()}@test.local`);
    assert.deepEqual(Object.keys(known), Object.keys(unknown));
  });

  test('only the invited, verified address can accept', async ({ assert }) => {
    const { invite } = await seedCompany();
    const email = `ci-${uniq()}@test.local`;
    const sent = await invite(email);
    await assert.rejects(
      async () => InviteService.accept(sent.token, await makeUser()),
      /different/
    );
    const user = await makeUser(email, false);
    assert.deepEqual(await InviteService.listPendingForUser(user), []);
    await assert.rejects(() => InviteService.accept(sent.token, user), /Verify your email/);
    await user.merge({ emailVerified: true }).save();
    await InviteService.accept(sent.token, user);
  });

  test('admins invite below themselves, members not at all', async ({ assert }) => {
    const { company, owner, invite } = await seedCompany();
    const [admin, member] = [
      await addProfile(company.id, 'admin'),
      await addProfile(company.id, 'member'),
    ];
    const email = () => `ci-${uniq()}@test.local`;
    await assert.rejects(() => invite(email(), 'admin', admin), /below your own/);
    await assert.rejects(() => invite(email(), 'viewer', member), /Only admin or owner/);
    const other = await seedCompany();
    await assert.rejects(() => invite(email(), 'viewer', other.owner), /Access denied/);
    await invite(email(), 'viewer', admin);
    await invite(email(), 'admin', owner);

    assert.lengthOf(await CompanyInviteService.list(company.id, admin), 2);
    await assert.rejects(() => CompanyInviteService.list(company.id, member), /Only admin/);
    await assert.rejects(() => CompanyInviteService.list(company.id, other.owner), /Access denied/);
  });

  test('members and open invites are a conflict', async ({ assert }) => {
    const { company, invite } = await seedCompany();
    const member = await addProfile(company.id, 'member');
    const { email } = await User.findOrFail(member.userId);
    await assert.rejects(() => invite(email), /already a member/);
    await member.merge({ status: 'suspended' }).save();
    await assert.rejects(() => invite(email), /suspended/);
  });

  test('a second invite is refused until the first is withdrawn or expired', async ({ assert }) => {
    const { company, owner, invite } = await seedCompany();
    const user = await makeUser();
    const first = await invite(user.email);
    const stored = await CompanyInvite.findOrFail(first.id);
    await stored.merge({ expiresAt: DateTime.now().minus({ minutes: 1 }) }).save();
    await assert.rejects(() => InviteService.accept(first.token, user), /expired/);

    const second = await invite(user.email);
    await CompanyInviteService.revoke(company.id, owner, second.id);
    await assert.rejects(() => InviteService.accept(second.token, user), /withdrawn/);
    await assert.rejects(
      () => CompanyInviteService.revoke(company.id, owner, second.id),
      /not found/
    );
    await invite(user.email);
    await assert.rejects(() => invite(user.email), /already pending/);
  });

  test("only the owner revokes an admin's invite and sees its link", async ({ assert }) => {
    const { company, owner, invite } = await seedCompany();
    const admin = await addProfile(company.id, 'admin');
    const forAdmin = await invite('next-admin@test.local', 'admin');
    const forMember = await invite('next-member@test.local');
    const links = async (by: Profile) =>
      (await CompanyInviteService.list(company.id, by)).filter((i) => i.token).map((i) => i.id);

    assert.sameMembers(await links(owner), [forAdmin.id, forMember.id]);
    assert.deepEqual(await links(admin), [forMember.id]);
    await assert.rejects(
      () => CompanyInviteService.revoke(company.id, admin, forAdmin.id),
      /below your own/
    );
    await CompanyInviteService.revoke(company.id, admin, forMember.id);
    await CompanyInviteService.revoke(company.id, owner, forAdmin.id);
  });

  test('someone who left gets their old profile back', async ({ assert }) => {
    const { company, invite } = await seedCompany();
    const profile = await addProfile(company.id, 'admin');
    await profile.merge({ status: 'inactive', leftAt: DateTime.now(), displayName: 'Kept' }).save();
    const user = await User.findOrFail(profile.userId);
    await InviteService.accept((await invite(user.email, 'viewer')).token, user);
    await profile.refresh();
    assert.deepEqual(
      [profile.status, profile.role, profile.displayName, profile.leftAt],
      ['active', 'viewer', 'Kept', null]
    );
  });
});

test.group('company invites over HTTP', (group) => {
  let api: Awaited<ReturnType<typeof startApi>>;
  group.each.setup(() => testUtils.db().withGlobalTransaction());
  group.setup(async () => {
    api = await startApi();
  });
  group.teardown(() => api.stop());

  test('invite, list, show, accept, withdraw', async ({ assert }) => {
    const [boss, guest] = await Promise.all(
      ['boss', 'guest'].map((name) =>
        User.create({
          name,
          email: `cih-${name}-${Date.now()}@test.local`,
          password: 'secret12345',
          emailVerified: true,
        })
      )
    );
    const { company } = await CompanyService.createCompany(boss!.id, { name: 'Over HTTP' });
    const call = async (user: User | null, method: string, path: string, body?: unknown) => {
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      headers.accept = 'application/json';
      if (user) headers.authorization = `Bearer ${await AuthService.issueAccessToken(user)}`;
      const res = await fetch(api.url + path, { method, headers, body: JSON.stringify(body) });
      return { status: res.status, body: (await res.json()) as any };
    };
    const base = `/api/companies/${company.id}/invites`;

    assert.equal((await call(guest!, 'POST', base, { email: guest!.email })).status, 403);
    assert.equal((await call(boss!, 'POST', base, { email: 'x' })).status, 422);
    const sent = await call(boss!, 'POST', base, { email: guest!.email });
    assert.equal(sent.status, 201);
    assert.lengthOf((await call(boss!, 'GET', base)).body, 1);
    assert.equal((await call(guest!, 'GET', base)).status, 403);

    const shown = await call(null, 'GET', `/api/invites/${sent.body.token}`);
    assert.equal(shown.body.company.name, 'Over HTTP');
    const accepted = await call(guest!, 'POST', `/api/invites/${sent.body.token}/accept`);
    assert.equal(accepted.body.companySlug, company.slug);

    const other = await call(boss!, 'POST', base, { email: `later-${guest!.email}` });
    assert.equal((await call(boss!, 'DELETE', `${base}/${other.body.id}`)).status, 200);
    assert.lengthOf((await call(boss!, 'GET', base)).body, 0);
  });
});
