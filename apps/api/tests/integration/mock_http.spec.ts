import { randomUUID } from 'node:crypto';
import { test } from '@japa/runner';
import testUtils from '@adonisjs/core/services/test_utils';
import env from '#start/env';
import Endpoint from '#models/endpoint';
import Project from '#models/project';
import User from '#models/user';
import * as AuthService from '#services/auth_service';
import * as RateLimiter from '#services/rate_limiter';
import { startApi } from '../helpers/api_server.js';

/** Mocks over HTTP: bad paths, calls from other sites, and limits. */
test.group('mock requests over HTTP', (group) => {
  let api: Awaited<ReturnType<typeof startApi>>;
  group.each.setup(() => testUtils.db().withGlobalTransaction());
  group.each.setup(() => {
    RateLimiter.reset();
    return () => {
      env.set('MOCK_LIMIT_PER_IP', 600);
      env.set('MOCK_LIMIT_PER_PROJECT', 3000);
    };
  });
  group.setup(async () => {
    api = await startApi();
  });
  group.teardown(() => api.stop());

  async function seed(opts: { cors?: boolean; isPublic?: boolean } = {}) {
    const owner = await User.create({
      name: 'U',
      email: `mh-${randomUUID()}@test.local`,
      password: 'secret12345',
      emailVerified: true,
    });
    const project = await Project.create({
      name: 'P',
      slug: `mh-${randomUUID()}`,
      basePath: '/',
      ownerId: owner.id,
      isPublic: opts.isPublic ?? true,
      settings: { cors: opts.cors ?? true, log_requests: false, global_headers: {} },
    });
    const add = (path: string) =>
      Endpoint.create({
        projectId: project.id,
        method: 'GET',
        path,
        statusCode: 200,
        responseBody: { ok: true },
        responseHeaders: {},
        delayMs: 0,
        isActive: true,
        createdBy: owner.id,
      });
    return { owner, project, add, url: `${api.url}/mock/${project.slug}` };
  }

  const preflight = (url: string) =>
    fetch(url, {
      method: 'OPTIONS',
      headers: {
        origin: 'https://shop.example',
        'access-control-request-method': 'PUT',
        'access-control-request-headers': 'authorization,content-type',
      },
    });

  test('an endpoint saved with a broken path does not break the others', async ({ assert }) => {
    const { add, url } = await seed();
    await add('/a/*');
    await add('/b/(');
    await add('/users/:id');
    assert.equal((await fetch(`${url}/users/1`)).status, 200);
    assert.equal((await fetch(`${url}/a/1`)).status, 404);
  });

  test('a path that can not be matched is refused when saving', async ({ assert }) => {
    const { owner, project } = await seed();
    const token = await AuthService.issueAccessToken(owner);
    const save = (path: string) =>
      fetch(`${api.url}/api/projects/${project.id}/endpoints`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ method: 'GET', path }),
      });
    const refused = await save('/files/*');
    assert.equal(refused.status, 422);
    assert.include(await refused.text(), '/:rest*');
    assert.equal((await save('/files/:rest*')).status, 201);
  });

  test('with CORS on, any site may send requests and read answers and errors', async ({
    assert,
  }) => {
    const { add, url } = await seed();
    await add('/ping');
    const asked = await preflight(`${url}/ping`);
    assert.equal(asked.status, 204);
    assert.equal(asked.headers.get('access-control-allow-origin'), '*');
    assert.include(asked.headers.get('access-control-allow-methods')!, 'PUT');
    assert.equal(asked.headers.get('access-control-allow-headers'), 'authorization,content-type');
    for (const path of ['/ping', '/missing']) {
      const res = await fetch(url + path, { headers: { origin: 'https://shop.example' } });
      assert.equal(res.headers.get('access-control-allow-origin'), '*');
      assert.isNull(res.headers.get('access-control-allow-credentials'));
    }
  });

  test('with CORS off, on a private project or an unknown one, the answer is no', async ({
    assert,
  }) => {
    const off = await seed({ cors: false });
    const hidden = await seed({ isPublic: false });
    for (const url of [off.url, hidden.url, `${api.url}/mock/nope-${randomUUID()}`]) {
      const res = await preflight(`${url}/ping`);
      assert.equal(res.status, 204);
      assert.isNull(res.headers.get('access-control-allow-origin'));
    }
  });

  test('the dashboard keeps its own CORS rules', async ({ assert }) => {
    const origin = new URL(env.get('APP_URL') ?? 'http://localhost:3001').origin;
    const res = await fetch(`${api.url}/health`, { headers: { origin } });
    assert.equal(res.headers.get('access-control-allow-origin'), origin);
  });

  test('requests are limited per address and per project', async ({ assert }) => {
    const { add, url } = await seed();
    await add('/ping');
    env.set('MOCK_LIMIT_PER_PROJECT', 3);
    for (let i = 0; i < 3; i++) assert.equal((await fetch(`${url}/ping`)).status, 200);
    const limited = await fetch(`${url}/ping`);
    assert.equal(limited.status, 429);
    assert.isAbove(Number(limited.headers.get('retry-after')), 0);
    assert.equal(limited.headers.get('access-control-allow-origin'), '*');

    const other = await seed();
    await other.add('/ping');
    assert.equal((await fetch(`${other.url}/ping`)).status, 200);
    env.set('MOCK_LIMIT_PER_IP', 1);
    assert.equal((await fetch(`${other.url}/ping`)).status, 429);
    env.set('MOCK_LIMIT_PER_IP', 0);
    assert.equal((await fetch(`${other.url}/ping`)).status, 200);
  });
});
