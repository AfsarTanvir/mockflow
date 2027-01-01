import { randomUUID } from 'node:crypto';
import { test } from '@japa/runner';
import testUtils from '@adonisjs/core/services/test_utils';
import User from '#models/user';
import * as AuthService from '#services/auth_service';
import { startApi } from '../helpers/api_server.js';

test.group('rate limits', (group) => {
  let api: Awaited<ReturnType<typeof startApi>>;
  group.each.setup(() => testUtils.db().withGlobalTransaction());
  group.setup(async () => {
    api = await startApi();
  });
  group.teardown(() => api.stop());

  async function signIn() {
    const user = await User.create({
      name: 'U',
      email: `th-${randomUUID()}@test.local`,
      password: 'secret12345',
      emailVerified: true,
    });
    const token = await AuthService.issueAccessToken(user);
    const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
    return async (path: string) =>
      (await fetch(api.url + path, { method: 'POST', headers, body: '{}' })).status;
  }

  const invite = () => `/api/projects/${randomUUID()}/team/invite`;

  test('invites are limited per person, over all projects', async ({ assert }) => {
    const ann = await signIn();
    const bo = await signIn();
    for (let i = 0; i < 30; i++) assert.equal(await ann(invite()), 422);
    assert.equal(await ann(invite()), 429);
    assert.equal(await bo(invite()), 422);
  });

  test('asking for the verification email again is limited', async ({ assert }) => {
    const ann = await signIn();
    const resend = '/api/auth/resend-verification';
    for (let i = 0; i < 5; i++) assert.equal(await ann(resend), 422);
    assert.equal(await ann(resend), 429);
    assert.equal(await ann(invite()), 422);
  });

  test('without signing in, the limit is per address', async ({ assert }) => {
    const post = async () =>
      (await fetch(`${api.url}/api/auth/forgot-password`, { method: 'POST' })).status;
    for (let i = 0; i < 5; i++) assert.equal(await post(), 422);
    assert.equal(await post(), 429);
  });
});
