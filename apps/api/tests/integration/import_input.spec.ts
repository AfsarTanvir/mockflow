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
