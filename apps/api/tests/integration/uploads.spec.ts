import { existsSync, watch } from 'node:fs';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from '@japa/runner';
import router from '@adonisjs/core/services/router';
import testUtils from '@adonisjs/core/services/test_utils';
import EndpointScenario from '#models/endpoint_scenario';
import ScenarioRule from '#models/scenario_rule';
import User from '#models/user';
import * as AuthService from '#services/auth_service';
import * as AvatarService from '#services/avatar_service';
import * as EndpointService from '#services/endpoint_service';
import * as ProjectService from '#services/project_service';
import { startApi } from '../helpers/api_server.js';

test.group('uploads', (group) => {
  let api: Awaited<ReturnType<typeof startApi>>;
  let tmp: string;
  const systemTmp = process.env.TMPDIR;

  group.each.setup(() => testUtils.db().withGlobalTransaction());
  group.setup(async () => {
    api = await startApi();
    // Uploads go to the OS temp folder: use an empty one, to see what is written.
    tmp = await mkdtemp(join(tmpdir(), 'mockflow-uploads-'));
    process.env.TMPDIR = tmp;
  });
  group.teardown(async () => {
    if (systemTmp === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = systemTmp;
    await rm(tmp, { recursive: true });
    await api.stop();
  });

  /** Send a file and return the response with every temp file seen meanwhile. */
  async function send(path: string, token: string | null, field: string, file: File, extra = {}) {
    const body = new FormData();
    for (const [key, value] of Object.entries(extra)) body.set(key, String(value));
    body.set(field, file);
    const seen = new Set<string>();
    const watcher = watch(tmp, (_event, name) => name && seen.add(name));
    const headers: Record<string, string> = { accept: 'application/json' };
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetch(api.url + path, { method: 'POST', headers, body });
    const json = (await response.json()) as Record<string, any>;
    const left = (await readdir(tmp)).length;
    await new Promise((resolve) => setTimeout(resolve, 50));
    watcher.close();
    return { status: response.status, json, seen: seen.size, left };
  }

  async function setup() {
    const user = await User.create({
      name: 'U',
      email: `up-${Date.now()}@test.local`,
      password: 'secret12345',
      emailVerified: true,
    });
    const project = await ProjectService.createProject(user.id, { name: 'Uploads' });
    return { user, project, token: await AuthService.issueAccessToken(user) };
  }

  // A 1×1 PNG: the framework checks what is in the file, not just its name.
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  );
  const big = () => new File([new Uint8Array(8 * 1024 * 1024)], 'big.png', { type: 'image/png' });

  test('nothing is written for a request that is not signed in', async ({ assert }) => {
    const id = crypto.randomUUID();
    const paths = [
      '/api/auth/avatar',
      `/api/companies/${id}/avatar`,
      `/api/profiles/${id}/avatar`,
      `/api/projects/${id}/import/openapi/preview`,
      `/api/projects/${id}/import/postman/preview`,
    ];
    for (const path of paths) {
      const { status, seen } = await send(path, null, 'file', big());
      assert.deepEqual({ path, status, seen }, { path, status: 401, seen: 0 });
    }
    assert.equal((await send('/api/auth/login', null, 'file', big())).seen, 0);
    assert.equal((await send('/mock/no-such-project/x', null, 'file', big())).seen, 0);
  });

  test('every route that reads a file runs the upload middleware', ({ assert }) => {
    router.commit();
    const routes = Object.values(router.toJSON()).flat();
    const takesFile = routes.filter((r) => /avatar$|import\/\w+\/preview$/.test(r.pattern));
    assert.lengthOf(takesFile, 5);
    for (const route of takesFile) {
      const names = [...route.middleware.all()].map((m) => ('name' in m ? m.name : ''));
      assert.isAbove(names.indexOf('upload'), names.indexOf('auth'), route.pattern);
      assert.isAtLeast(names.indexOf('auth'), 0, route.pattern);
    }
  });

  test('an import is read and its temp file removed', async ({ assert }) => {
    const { project, token } = await setup();
    const spec = {
      openapi: '3.0.0',
      info: { title: 'T', version: '1' },
      paths: { '/pets': { get: { responses: { 200: { description: 'ok' } } } } },
    };
    const path = `/api/projects/${project.id}/import/openapi/preview`;
    const good = await send(path, token, 'file', new File([JSON.stringify(spec)], 'api.json'));
    assert.equal(good.status, 200);
    assert.include(JSON.stringify(good.json), '/pets');
    assert.equal(good.left, 0);

    const broken = await send(path, token, 'file', new File(['{'], 'api.json'));
    assert.deepEqual([broken.status, broken.left], [422, 0]);
  });

  test('an avatar is stored, one that is too big is refused and removed', async ({ assert }) => {
    const { user, token } = await setup();
    const image = new File([png], 'me.png', { type: 'image/png' });
    const stored = await send('/api/auth/avatar', token, 'avatar', image);
    assert.equal(stored.status, 200);
    const url: string = stored.json.avatarUrl;
    const served = await fetch(url);
    assert.equal(served.headers.get('content-type'), 'image/png');
    assert.equal((await served.arrayBuffer()).byteLength, png.length);
    assert.isFalse(existsSync(AvatarService.resolveServePath(basename(url))!), 'not on disk');
    assert.equal(stored.left, 0);

    await AvatarService.deleteIfUnused(url);
    assert.equal((await fetch(url)).status, 200, 'still in use');
    await User.query().where('id', user.id).update({ avatar_url: null });
    await AvatarService.deleteIfUnused(url);
    assert.equal((await fetch(url)).status, 404);

    const refused = await send('/api/auth/avatar', token, 'avatar', big());
    assert.deepEqual([refused.status, refused.left], [422, 0]);

    const huge = new File([new Uint8Array(21 * 1024 * 1024)], 'huge.png', { type: 'image/png' });
    const stopped = await send('/api/auth/avatar', token, 'avatar', huge);
    assert.deepEqual([stopped.status, stopped.left], [413, 0]);
  });

  test('mock rules can look at form fields, files sent to a mock are not kept', async ({
    assert,
  }) => {
    const { user, project } = await setup();
    project.isPublic = true;
    await project.save();
    const endpoint = await EndpointService.createEndpoint(project.id, user.id, {
      method: 'POST',
      path: '/form',
      statusCode: 200,
    });
    for (const [field, operator, statusCode] of [
      ['kind', 'equals', 201],
      ['photo', 'exists', 202],
    ] as const) {
      const scenario = await EndpointScenario.create({
        endpointId: endpoint.id,
        name: field,
        statusCode,
        isActive: false,
        priority: 1,
      });
      const value = operator === 'equals' ? 'cat' : null;
      await ScenarioRule.create({
        scenarioId: scenario.id,
        source: 'body',
        field,
        operator,
        value,
      });
    }
    const path = `/mock/${project.slug}/form`;
    const byField = await send(path, null, 'file', big(), { kind: 'cat' });
    assert.deepEqual([byField.status, byField.seen], [201, 0]);
    const byFile = await send(path, null, 'photo', big(), { kind: 'dog' });
    assert.deepEqual([byFile.status, byFile.seen], [202, 0]);
    assert.equal((await send(path, null, 'file', big())).status, 200);
  });
});
