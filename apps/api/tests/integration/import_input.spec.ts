import { test } from '@japa/runner';
import { randomUUID } from 'node:crypto';
import testUtils from '@adonisjs/core/services/test_utils';
import Endpoint from '#models/endpoint';
import User from '#models/user';
import * as AuthService from '#services/auth_service';
import * as ImportService from '#services/import_service';
import * as ProjectService from '#services/project_service';
import { startApi } from '../helpers/api_server.js';

test.group('import and version input', (group) => {
  let api: Awaited<ReturnType<typeof startApi>>;
  group.each.setup(() => testUtils.db().withGlobalTransaction());
  group.setup(async () => {
    api = await startApi();
  });
  group.teardown(() => api.stop());

  async function setup() {
    const user = await User.create({
      name: 'U',
      email: `im-${randomUUID()}@test.local`,
      password: 'secret12345',
      emailVerified: true,
    });
    const project = await ProjectService.createProject(user.id, { name: 'Imports' });
    const token = await AuthService.issueAccessToken(user);
    const post = (path: string, body: unknown) =>
      fetch(`${api.url}/api/projects/${project.id}${path}`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify(body),
      });
    return { user, project, post };
  }

  const ep = (extra = {}) => ({ method: 'GET', path: '/a', statusCode: 200, ...extra });

  test('a bad import is a 422 and changes nothing', async ({ assert }) => {
    const { project, post } = await setup();
    const bad: Record<string, unknown[]> = {
      'the same endpoint twice': [ep(), ep()],
      'a path that can not be matched': [ep(), ep({ path: '/x/*' })],
      'a path that is too long': [ep({ path: `/${'x'.repeat(600)}` })],
      'a delay range the wrong way round': [ep({ delayMs: 100, delayMaxMs: 50 })],
      'a status that is not a whole number': [ep({ statusCode: 200.5 })],
      'a delay that is not a whole number': [ep({ delayMs: 1.5 })],
      'too many endpoints': Array.from({ length: 1001 }, (_, i) => ep({ path: `/p${i}` })),
    };
    for (const [what, endpoints] of Object.entries(bad)) {
      assert.equal((await post('/import/openapi/apply', { endpoints })).status, 422, what);
    }
    assert.lengthOf(await Endpoint.query().where('project_id', project.id), 0);
  });

  test('a good import keeps the random delay', async ({ assert }) => {
    const { project, post } = await setup();
    const endpoints = [ep({ delayMs: 10, delayMaxMs: 20 }), ep({ method: 'POST' })];
    assert.equal((await post('/import/openapi/apply', { endpoints })).status, 200);
    const saved = await Endpoint.query().where('project_id', project.id).where('method', 'GET');
    assert.equal(saved[0]!.delayMaxMs, 20);
  });

  test('a big import keeps its order, and replaces only what it is told to', async ({ assert }) => {
    const { project, post } = await setup();
    const first = [ep({ path: '/keep' }), ep({ path: '/change', responseBody: { v: 1 } })];
    await post('/import/openapi/apply', { endpoints: first });
    const before = await Endpoint.query().where('project_id', project.id).where('path', '/change');

    const many = Array.from({ length: 998 }, (_, i) => ep({ path: `/p${998 - i}` }));
    const changed = { statusCode: 404, responseBody: 'gone', responseHeaders: { 'x-a': '1' } };
    const again = first.map((e) => ({ ...e, ...changed }));
    const answer = await post('/import/openapi/apply', {
      endpoints: [...again, ...many],
      resolutions: { 'GET /change': 'overwrite' },
    });
    const { created, overwritten, skipped } = (await answer.json()) as Record<string, number>;
    assert.deepEqual([created, overwritten, skipped], [998, 1, 1]);

    const all = await Endpoint.query().where('project_id', project.id).orderBy('created_at');
    assert.deepEqual(
      all.map((e) => e.path),
      ['/keep', '/change', ...many.map((e) => e.path)]
    );
    assert.equal(all[0]!.statusCode, 200);
    const { id, statusCode, responseBody, responseHeaders, createdAt } = all[1]!;
    assert.deepEqual(
      { statusCode, responseBody: responseBody as unknown, responseHeaders },
      changed
    );
    assert.equal(id, before[0]!.id);
    assert.equal(createdAt.toMillis(), before[0]!.createdAt.toMillis());
  });

  test('numbers in endpoints and scenarios are whole and not too big', async ({ assert }) => {
    const { project, post } = await setup();
    assert.equal((await post('/endpoints', ep({ statusCode: 200.5 }))).status, 422);
    assert.equal((await post('/endpoints', ep({ delayMaxMs: 0.5 }))).status, 422);
    const endpoint = await Endpoint.create({
      ...{ projectId: project.id, method: 'GET', path: '/s', statusCode: 200, delayMs: 0 },
      ...{ responseBody: null, responseHeaders: {}, isActive: true },
    });
    for (const priority of [1.5, 3_000_000_000]) {
      const body = { name: 'S', statusCode: 500, priority };
      assert.equal((await post(`/../../endpoints/${endpoint.id}/scenarios`, body)).status, 422);
    }
  });

  test('the preview leaves out what can not be imported and says so', async ({ assert }) => {
    const { user, project } = await setup();
    const spec = {
      openapi: '3.0.0',
      paths: {
        '/ok/{user-id}': { get: {} },
        '/ok/{user_id}': { get: {} },
        '/bad/*': { get: {} },
      },
    };
    const result = await ImportService.preview(project.id, user.id, spec, 'openapi');
    assert.deepEqual(
      result.endpoints.map((e) => e.path),
      ['/ok/:user_id']
    );
    assert.lengthOf(result.warnings, 2);
  });

  test('a version message must be a text of at most 500 characters', async ({ assert }) => {
    const { post } = await setup();
    for (const message of ['x'.repeat(501), { a: 1 }]) {
      assert.equal((await post('/versions', { message })).status, 422);
    }
    for (const body of [{}, { message: null }, { message: 'v1' }]) {
      assert.equal((await post('/versions', body)).status, 201);
    }
  });
});
