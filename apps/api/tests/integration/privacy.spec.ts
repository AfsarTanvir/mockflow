import { test } from '@japa/runner';
import { DateTime } from 'luxon';
import testUtils from '@adonisjs/core/services/test_utils';
import env from '#start/env';
import ImpersonationLog from '#models/impersonation_log';
import Profile, { type ProfileRole } from '#models/profile';
import User from '#models/user';
import * as AdminAccessService from '#services/admin_access_service';
import * as AdminService from '#services/admin_service';
import * as AuthService from '#services/auth_service';
import * as CompanyService from '#services/company_service';
import { startApi } from '../helpers/api_server.js';

test.group('who sees what of a company', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction());

  let n = 0;
  const makeUser = () =>
    User.create({
      name: 'U',
      email: `pr-${Date.now()}-${(n += 1)}@test.local`,
      password: 'secret12345',
      emailVerified: true,
    });
  const makeCompany = async (visibility: 'private' | 'public' = 'private') => {
    const owner = await makeUser();
    const { company } = await CompanyService.createCompany(owner.id, {
      name: `Co ${Date.now()}-${(n += 1)}`,
      visibility,
      billingEmail: 'billing@test.local',
    });
    return { owner, company };
  };
  const join = async (companyId: string, role: ProfileRole) => {
    const user = await makeUser();
    const profile = await Profile.create({
      userId: user.id,
      companyId,
      displayName: 'P',
      avatarUrl: null,
      role,
      status: 'active',
      visibility: 'public',
      joinedAt: DateTime.now(),
    });
    return { user, profile };
  };

  test('billing details are for the owner and admins', async ({ assert, cleanup }) => {
    const api = await startApi();
    cleanup(api.stop);
    const { owner, company } = await makeCompany();
    const seenBy = async (user: User) => {
      const authorization = `Bearer ${await AuthService.issueAccessToken(user)}`;
      const response = await fetch(`${api.url}/api/companies/${company.slug}`, {
        headers: { authorization },
      });
      return ((await response.json()) as { billingEmail: string | null }).billingEmail;
    };
    assert.equal(await seenBy(owner), 'billing@test.local');
    assert.equal(await seenBy((await join(company.id, 'admin')).user), 'billing@test.local');
    assert.isNull(await seenBy((await join(company.id, 'member')).user));
    assert.isNull(await seenBy((await join(company.id, 'viewer')).user));
  });

  test('a public profile does not reveal a private company', async ({ assert, cleanup }) => {
    const api = await startApi();
    cleanup(api.stop);
    for (const [visibility, status] of [
      ['private', 404],
      ['public', 200],
    ] as const) {
      const { owner, company } = await makeCompany(visibility);
      const { profile } = await join(company.id, 'member');
      const url = `${api.url}/api/profiles/${profile.id}`;
      assert.equal((await fetch(url)).status, status, visibility);
      const authorization = `Bearer ${await AuthService.issueAccessToken(owner)}`;
      assert.equal((await fetch(url, { headers: { authorization } })).status, 200);
    }
  });

  test('platform admins can’t sign in as each other, and each use is recorded', async ({
    assert,
    cleanup,
  }) => {
    const { owner: admin, company } = await makeCompany();
    const before = env.get('MASTER_COMPANY_SLUG') ?? '';
    env.set('MASTER_COMPANY_SLUG', company.slug);
    AdminAccessService.clearMasterCompanyCache();
    cleanup(() => {
      env.set('MASTER_COMPANY_SLUG', before);
      AdminAccessService.clearMasterCompanyCache();
    });

    const { user: other } = await join(company.id, 'admin');
    await assert.rejects(
      () => AdminService.impersonate(other.id, admin, '127.0.0.1'),
      /another platform admin/
    );
    assert.lengthOf(await ImpersonationLog.query().where('admin_id', admin.id), 0);

    const user = await makeUser();
    const { target } = await AdminService.impersonate(user.id, admin, '127.0.0.1');
    assert.equal(target.id, user.id);
    const [log] = await ImpersonationLog.query().where('admin_id', admin.id);
    assert.equal(log?.targetEmail, user.email);
    assert.equal(log?.ip, '127.0.0.1');
  });
});
