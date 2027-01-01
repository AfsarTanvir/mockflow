import { test } from '@japa/runner';
import testUtils from '@adonisjs/core/services/test_utils';
import encryption from '@adonisjs/core/services/encryption';
import { DateTime } from 'luxon';
import env from '#start/env';
import User from '#models/user';
import Project from '#models/project';
import Endpoint from '#models/endpoint';
import ProjectInvite from '#models/project_invite';
import TeamMember from '#models/team_member';
import * as AiQueries from '#queries/ai_queries';
import * as RateLimiter from '#services/rate_limiter';
import AiConnection from '#models/ai_connection';
import AiConversation from '#models/ai_conversation';
import AiMessage from '#models/ai_message';
import * as cache from '#services/cache_service';
import * as CompanyService from '#services/company_service';
import { executeTool, MAX_RESULT_CHARS } from '#services/ai/tool_executor';
import type { ProviderId } from '#services/ai/providers';
import { FakeAiProvider, GOOD_KEY } from '../helpers/fake_ai_provider.js';
import { startApi } from '../helpers/api_server.js';

/**
 * The assistant end to end over HTTP: real routes, real provider SDKs, and a fake
 * provider that is strict about the history it gets.
 */
test.group('AI assistant', (group) => {
  const fake = new FakeAiProvider();
  let api: Awaited<ReturnType<typeof startApi>>;

  group.setup(async () => {
    await cache.isConnected();
    await fake.start();
    api = await startApi();
    env.set('AI_ANTHROPIC_BASE_URL', fake.url('anthropic'));
    env.set('AI_OPENAI_BASE_URL', fake.url('responses'));
    env.set('AI_GEMINI_BASE_URL', fake.url('chat'));
    env.set('AI_OPENROUTER_BASE_URL', fake.url('openrouter'));
    return async () => {
      await api.stop();
      await fake.stop();
    };
  });
  group.each.setup(() => testUtils.db().withGlobalTransaction());
  group.each.setup(async () => {
    fake.reset();
    // All specs come from one address, and together they pass the limit per minute.
    RateLimiter.reset();
    await cache.flushAll().catch(() => {});
  });

  let n = 0;
  async function makeUser(tokenName?: string) {
    const user = await User.create({
      name: `AI User ${(n += 1)}`,
      email: `ai-${Date.now()}-${n}@test.dev`,
      password: 'secret123',
      emailVerified: true,
    });
    const token = await User.accessTokens.create(user, ['*'], { name: tokenName });
    return { user, auth: `Bearer ${token.value!.release()}` };
  }
  type Person = Awaited<ReturnType<typeof makeUser>>;

  async function makeProject(owner: User, name = 'Shop') {
    const project = await Project.create({
      name,
      slug: `ai-${Date.now()}-${(n += 1)}`,
      ownerId: owner.id,
      basePath: '/',
      isPublic: false,
      settings: { cors: true, log_requests: false },
    });
    await TeamMember.create({
      projectId: project.id,
      userId: owner.id,
      role: 'owner',
      invitedAt: DateTime.now(),
    });
    return project;
  }

  function connect(person: Person, provider: ProviderId = 'anthropic', isActive = true) {
    return AiConnection.create({
      userId: person.user.id,
      provider,
      apiKey: encryption.encrypt(GOOD_KEY, { purpose: `ai-key:${person.user.id}` }),
      keyHint: '1234',
      model: 'some-model',
      isActive,
    });
  }

  async function call(person: Person, method: string, path: string, body?: unknown) {
    const res = await fetch(api.url + path, {
      method,
      headers: { Authorization: person.auth, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, text, body: text.startsWith('data:') ? null : JSON.parse(text) };
  }

  /** Call a streaming route and collect its events. */
  async function stream(person: Person, path: string, body: unknown) {
    const res = await call(person, 'POST', path, body);
    const events = res.text
      .split('\n\n')
      .filter((e) => e.startsWith('data: '))
      .map((e) => JSON.parse(e.slice(6)));
    const ids = events.filter((e) => e.type === 'conversation').map((e) => e.conversation.id);
    return {
      ...res,
      events,
      id: ids[0] as string,
      end: events.at(-1),
      text: events
        .filter((e) => e.type === 'text')
        .map((e) => e.delta)
        .join(''),
    };
  }
  const ask = (person: Person, content: string, id?: string) =>
    stream(person, id ? `/api/ai/conversations/${id}/messages` : '/api/ai/conversations', {
      content,
    });
  const answer = (person: Person, id: string, decisions: Record<string, boolean>) =>
    stream(person, `/api/ai/conversations/${id}/approvals`, { decisions });
  const lastMessage = (id: string) =>
    AiMessage.query().where('conversation_id', id).orderBy('id', 'desc').firstOrFail();

  /* ---- connections ---- */

  test('stores a checked key encrypted and never returns it', async ({ assert }) => {
    const me = await makeUser();
    const res = await call(me, 'POST', '/api/ai/connections', {
      provider: 'anthropic',
      apiKey: ` ${GOOD_KEY} `,
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.connection.model, 'claude-opus-5-6');
    assert.equal(res.body.connection.keyHint, '1234');
    assert.notInclude(res.text, GOOD_KEY);

    const row = await AiConnection.findByOrFail('userId', me.user.id);
    assert.notInclude(row.apiKey, GOOD_KEY);
    assert.isNull(encryption.decrypt(row.apiKey, 'ai-key:someone-else'));

    const list = await call(me, 'GET', '/api/ai/connections');
    assert.notInclude(list.text, row.apiKey);
    assert.notProperty(list.body.connections[0], 'apiKey');
  });

  test('a rejected key is a 422 without the key in it, and nothing is stored', async ({
    assert,
  }) => {
    const me = await makeUser();
    for (const provider of ['anthropic', 'openai', 'gemini', 'openrouter']) {
      const apiKey = 'sk-wrong-key-9999';
      const res = await call(me, 'POST', '/api/ai/connections', { provider, apiKey });
      assert.equal(res.status, 422, provider);
      assert.match(res.body.message, /rejected the API key/);
      assert.notInclude(res.text, apiKey);
    }
    assert.lengthOf(await AiConnection.query().where('user_id', me.user.id), 0);
  });

  test('lists only chat models, and keeps one connection active', async ({ assert }) => {
    const me = await makeUser();
    const openai = await call(me, 'POST', '/api/ai/connections', {
      provider: 'openai',
      apiKey: GOOD_KEY,
    });
    assert.deepEqual(openai.body.models, ['gpt-6.2-sol', 'gpt-6-luna']);
    const gemini = await call(me, 'POST', '/api/ai/connections', {
      provider: 'gemini',
      apiKey: GOOD_KEY,
    });
    assert.deepEqual(gemini.body.models, ['gemini-3.5-flash-lite', 'gemini-3.8-flash']);

    const active = async () =>
      (await call(me, 'GET', '/api/ai/connections')).body.connections
        .filter((c: any) => c.isActive)
        .map((c: any) => c.provider);
    assert.deepEqual(await active(), ['gemini']);
    await call(me, 'PATCH', `/api/ai/connections/${openai.body.connection.id}`, { isActive: true });
    assert.deepEqual(await active(), ['openai']);
    await call(me, 'DELETE', `/api/ai/connections/${openai.body.connection.id}`);
    assert.deepEqual(await active(), ['gemini']);
  });

  test('keys and chats are private, also from an impersonating admin', async ({ assert }) => {
    const me = await makeUser();
    const other = await makeUser();
    const connection = await connect(me);
    await connect(other);
    const chat = await ask(me, 'hello');

    const own = `/api/ai/conversations/${chat.id}`;
    assert.equal((await call(me, 'GET', own)).status, 200);
    assert.equal((await call(other, 'GET', own)).status, 404);
    assert.equal((await call(other, 'PATCH', own, { title: 'x' })).status, 404);
    assert.equal((await call(other, 'DELETE', own)).status, 404);
    assert.equal((await call(other, 'POST', `${own}/messages`, { content: 'x' })).status, 404);
    const foreign = `/api/ai/connections/${connection.id}`;
    assert.equal((await call(other, 'GET', `${foreign}/models`)).status, 404);
    assert.equal((await call(other, 'DELETE', foreign)).status, 404);

    const token = await User.accessTokens.create(me.user, ['*'], {
      name: `impersonation:by:${other.user.id}`,
    });
    const admin = { user: me.user, auth: `Bearer ${token.value!.release()}` };
    assert.equal((await call(admin, 'GET', own)).status, 403);
    assert.equal((await call(admin, 'GET', '/api/ai/connections')).status, 403);
  });

  /* ---- the loop, per provider ---- */

  for (const provider of ['anthropic', 'openai', 'gemini', 'openrouter'] as const) {
    test(`${provider}: read, approve a change, and go on with a valid history`, async ({
      assert,
    }) => {
      const me = await makeUser();
      const project = await makeProject(me.user);
      await connect(me, provider);

      fake.script = [
        { text: 'Let me look.', calls: [{ name: 'list_projects', input: {} }] },
        {
          calls: [
            {
              name: 'create_endpoint',
              input: { projectId: project.id, method: 'GET', path: '/users', responseBody: [1] },
            },
          ],
        },
        { text: 'Created GET /users.' },
        { text: 'You are welcome.' },
      ];
      const first = await ask(me, 'Add a users endpoint');
      assert.deepEqual(first.end, { type: 'end', reason: 'approval' });
      assert.equal(first.text, 'Let me look.');
      assert.lengthOf(await Endpoint.query().where('project_id', project.id), 0);

      const waiting = (await lastMessage(first.id)).toolCalls![0]!;
      assert.equal(waiting.status, 'pending');
      assert.equal(waiting.target, 'Shop');

      const second = await answer(me, first.id, { [waiting.id]: true });
      assert.deepEqual(second.end, { type: 'end', reason: 'done' });
      const [created] = await Endpoint.query().where('project_id', project.id);
      assert.equal(created!.path, '/users');
      assert.deepEqual(created!.responseBody as unknown, [1]);

      const third = await ask(me, 'thanks', first.id);
      assert.equal(third.text, 'You are welcome.');
      assert.lengthOf(fake.requests, 4);
      // The result of the read reached the model.
      assert.include(JSON.stringify(fake.requests[1]!.body), 'Shop');
      assert.equal((await lastMessage(first.id)).inputTokens, 100);
    });
  }

  test('switching provider mid-chat replays the old turns in the new format', async ({
    assert,
  }) => {
    const me = await makeUser();
    await makeProject(me.user);
    const order = ['anthropic', 'openai', 'gemini', 'openrouter', 'anthropic'] as const;
    const connections = new Map<string, AiConnection>();
    for (const p of new Set(order)) connections.set(p, await connect(me, p, false));

    let id: string | undefined;
    for (const provider of order) {
      await call(me, 'PATCH', `/api/ai/connections/${connections.get(provider)!.id}`, {
        isActive: true,
      });
      fake.script = [{ calls: [{ name: 'list_projects', input: {} }] }, { text: 'Done.' }];
      const res = await ask(me, 'list them', id);
      id ??= res.id;
      assert.deepEqual(res.end, { type: 'end', reason: 'done' }, provider);
    }
    // Back on Claude, its own first turns are sent with their reasoning again.
    const blocks = fake.requests.at(-1)!.body.messages.flatMap((m: any) => m.content);
    assert.isTrue(blocks.some((b: any) => b.type === 'thinking'));
  });

  /* ---- approvals ---- */

  test('declined changes are not made, and the model is told', async ({ assert }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    await connect(me);
    fake.script = [
      { calls: [{ name: 'delete_project', input: { projectId: project.id } }] },
      { text: 'Okay, I left it.' },
    ];
    const first = await ask(me, 'delete Shop');
    const [waiting] = (await lastMessage(first.id)).toolCalls!;
    await answer(me, first.id, { [waiting!.id]: false });

    assert.exists(await Project.find(project.id));
    assert.include(JSON.stringify(fake.requests.at(-1)!.body), 'The user declined');
    // The answer can't be changed afterwards.
    const again = await call(me, 'POST', `/api/ai/conversations/${first.id}/approvals`, {
      decisions: { [waiting!.id]: true },
    });
    assert.equal(again.status, 409);
    assert.exists(await Project.find(project.id));
  });

  test('writing a new message instead of answering declines the change', async ({ assert }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    await connect(me);
    fake.script = [
      { calls: [{ name: 'delete_project', input: { projectId: project.id } }] },
      { text: 'Fine.' },
    ];
    const first = await ask(me, 'delete Shop');
    const second = await ask(me, 'wait, no', first.id);
    assert.deepEqual(second.end, { type: 'end', reason: 'done' });
    assert.exists(await Project.find(project.id));
  });

  test('auto-approve covers edits but never deletes', async ({ assert }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    await connect(me);
    const { id } = await ask(me, 'hi');
    await call(me, 'PATCH', `/api/ai/conversations/${id}`, { autoApprove: true });

    fake.script = [
      {
        calls: [
          { name: 'create_project', input: { name: 'Cafe' } },
          { name: 'update_project', input: { projectId: project.id, name: 'Store' } },
          { name: 'delete_project', input: { projectId: project.id } },
        ],
      },
    ];
    const res = await ask(me, 'rename it, then delete it', id);
    assert.deepEqual(res.end, { type: 'end', reason: 'approval' });
    assert.equal((await Project.findOrFail(project.id)).name, 'Store');
    assert.deepEqual(
      (await lastMessage(id)).toolCalls!.map((c) => [c.status, c.target]),
      [
        ['done', 'Cafe'],
        ['done', 'Shop'],
        ['pending', 'Store'],
      ]
    );
  });

  test('every waiting change needs an answer', async ({ assert }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    await connect(me);
    const input = { projectId: project.id };
    fake.script = [
      {
        calls: [
          { name: 'save_version', input },
          { name: 'delete_project', input },
        ],
      },
    ];
    const { id } = await ask(me, 'go');
    const [first] = (await lastMessage(id)).toolCalls!;
    const res = await call(me, 'POST', `/api/ai/conversations/${id}/approvals`, {
      decisions: { [first!.id]: true },
    });
    assert.equal(res.status, 422);
    assert.equal((await lastMessage(id)).toolCalls![0]!.status, 'pending');
  });

  test('a change cut off by a crash is reported, not repeated', async ({ assert }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    await connect(me);
    fake.script = [{ calls: [{ name: 'save_version', input: { projectId: project.id } }] }];
    const { id } = await ask(me, 'save');
    const message = await lastMessage(id);
    message.toolCalls = message.toolCalls!.map((c) => ({ ...c, status: 'running' as const }));
    await message.save();

    const res = await ask(me, 'did it work?', id);
    assert.deepEqual(res.end, { type: 'end', reason: 'done' });
    assert.include(JSON.stringify(fake.requests.at(-1)!.body), 'may or may not have run');
  });

  /* ---- permissions and the boundary ---- */

  test('the agent has exactly the user’s permissions', async ({ assert }) => {
    const owner = await makeUser();
    const viewer = await makeUser();
    const project = await makeProject(owner.user, 'Private');
    const hidden = await makeProject(owner.user, 'Hidden');
    await TeamMember.create({
      projectId: project.id,
      userId: viewer.user.id,
      role: 'viewer',
      invitedAt: DateTime.now(),
    });
    const as = { authorization: viewer.auth };
    const read = await executeTool('get_project', { projectId: project.id }, as);
    assert.isTrue(read.ok);
    const other = await executeTool('get_project', { projectId: hidden.id }, as);
    assert.isFalse(other.ok);
    assert.include(other.content, '403');
    const input = { projectId: project.id, method: 'GET', path: '/x' };
    const write = await executeTool('create_endpoint', input, as);
    assert.include(write.content, '403');
    const mock = await executeTool(
      'call_mock',
      { slug: hidden.slug, method: 'GET', path: '/x' },
      as
    );
    assert.include(mock.content, '"status":404');
  });

  test('the model never sees the link of an invite', async ({ assert }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    const { company } = await CompanyService.createCompany(me.user.id, { name: project.name });
    const as = { authorization: me.auth };
    const who = { email: 'guest@test.local', role: 'member' };
    for (const [tool, input] of [
      ['invite_to_project', { projectId: project.id, ...who }],
      ['list_project_members', { projectId: project.id }],
      ['invite_company_member', { companyId: company.id, ...who }],
      ['list_company_invites', { companyId: company.id }],
    ] as const) {
      const { ok, content } = await executeTool(tool, input, as);
      assert.isTrue(ok, content);
      assert.include(content, who.email, tool);
      assert.notInclude(content, 'token', tool);
    }
  });

  test('hostile tool input can’t leave its route', async ({ assert }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    const as = { authorization: me.auth };
    for (const projectId of ['..', '../auth/me', `${project.id}/team`, '', null, 5]) {
      const res = await executeTool('get_project', { projectId } as any, as);
      assert.isFalse(res.ok, String(projectId));
      assert.include(res.content, 'must be a UUID');
    }
    const escapes = [
      `/../../api/projects/${project.id}`,
      `/%2e%2e/%2E%2e/api/projects/${project.id}`,
      `/x/../../../api/auth/me`,
      `/..\\..\\api/auth/me`,
      '@evil.test/',
      '//evil.test/../../../api/auth/me',
    ];
    for (const path of escapes) {
      const res = await executeTool(
        'call_mock',
        { slug: project.slug, method: 'DELETE', path },
        as
      );
      assert.isFalse(res.ok, path);
    }
    for (const slug of ['..', 'a/../../api', 'x?y', '']) {
      const res = await executeTool('call_mock', { slug, method: 'GET', path: '/x' }, as);
      assert.isFalse(res.ok, slug);
    }
    assert.exists(await Project.find(project.id));
    assert.isFalse((await executeTool('drop_tables', {}, as)).ok);
  });

  test('call_mock shows the response, does not follow redirects, keeps identity', async ({
    assert,
  }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    await Endpoint.create({
      projectId: project.id,
      method: 'POST',
      path: '/go/:id',
      statusCode: 302,
      responseBody: { id: '{{param.id}}' },
      responseHeaders: { Location: 'http://127.0.0.1:1/internal' },
      delayMs: 0,
      isActive: true,
      createdBy: me.user.id,
    });
    const res = await executeTool(
      'call_mock',
      {
        slug: project.slug,
        method: 'POST',
        path: '/go/42?x=1',
        requestHeaders: { Authorization: 'Bearer nope', 'X-MockFlow-Schedule': 'nope' },
        requestBody: { a: 1 },
      },
      { authorization: me.auth }
    );
    const out = JSON.parse(res.content);
    assert.equal(out.status, 302);
    assert.equal(out.headers.location, 'http://127.0.0.1:1/internal');
    assert.deepEqual(out.body, { id: '42' });
  });

  test('results are trimmed: no bodies in lists, no invite tokens, a size cap', async ({
    assert,
  }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    const big = await Endpoint.create({
      projectId: project.id,
      method: 'GET',
      path: '/big',
      statusCode: 200,
      responseBody: { secretBody: 'x'.repeat(50_000) },
      responseHeaders: {},
      delayMs: 0,
      isActive: true,
      createdBy: me.user.id,
    });
    const as = { authorization: me.auth };
    const list = await executeTool('list_endpoints', { projectId: project.id }, as);
    assert.include(list.content, '/big');
    assert.notInclude(list.content, 'secretBody');
    const one = await executeTool('get_endpoint', { endpointId: big.id }, as);
    assert.isBelow(one.content.length, MAX_RESULT_CHARS + 100);
    assert.include(one.content, '[cut:');

    // Straight into the table: the API would send a real email.
    await ProjectInvite.create({
      projectId: project.id,
      email: 'x@test.dev',
      role: 'viewer',
      token: 'invite-secret',
      invitedBy: me.user.id,
    });
    const members = await executeTool('list_project_members', { projectId: project.id }, as);
    assert.include(members.content, 'x@test.dev');
    assert.notInclude(members.content, 'invite-secret');
  });

  /* ---- when things go wrong ---- */

  test('needs a connection', async ({ assert }) => {
    const me = await makeUser();
    const res = await call(me, 'POST', '/api/ai/conversations', { content: 'hi' });
    assert.equal(res.status, 422);
    assert.lengthOf(await AiConversation.query().where('user_id', me.user.id), 0);
  });

  test('provider errors become readable events and the chat still works', async ({ assert }) => {
    const me = await makeUser();
    await connect(me);
    fake.script = [{ error: { status: 400, message: `bad thing with ${GOOD_KEY}` } }];
    const first = await ask(me, 'hi');
    assert.equal(first.end.type, 'error');
    assert.include(first.end.message, 'bad thing');
    assert.notInclude(first.end.message, GOOD_KEY);

    fake.script = [{ text: 'Hello again.' }];
    assert.equal((await ask(me, 'hi?', first.id)).text, 'Hello again.');
  });

  for (const provider of ['anthropic', 'openai', 'gemini'] as const) {
    test(`${provider}: cut-off, refused and dropped replies never run their calls`, async ({
      assert,
    }) => {
      const me = await makeUser();
      await makeProject(me.user);
      await connect(me, provider);
      const calls = [{ name: 'create_project', input: { name: 'Never' } }];
      const { id } = await ask(me, 'hi');
      await call(me, 'PATCH', `/api/ai/conversations/${id}`, { autoApprove: true });

      fake.script = [{ text: 'Creating', calls, stop: 'length' }];
      assert.deepEqual((await ask(me, 'go', id)).end, { type: 'end', reason: 'length' });

      if (provider !== 'openai') {
        fake.script = [{ text: 'No', calls, stop: 'refusal' }];
        assert.deepEqual((await ask(me, 'go', id)).end, { type: 'end', reason: 'refusal' });
      }

      fake.script = [{ text: 'This reply breaks off in the middle', calls, drop: true }];
      const dropped = await ask(me, 'go', id);
      assert.equal(dropped.end.type, 'error');
      assert.isNotEmpty((await lastMessage(id)).content);

      assert.deepEqual((await ask(me, 'still there?', id)).end, { type: 'end', reason: 'done' });
      assert.lengthOf(await Project.query().where('name', 'Never'), 0);
    });
  }

  test('bad arguments and unknown tools go back to the model as errors', async ({ assert }) => {
    const me = await makeUser();
    for (const provider of ['openai', 'gemini'] as const) {
      await AiConnection.query().where('user_id', me.user.id).update({ is_active: false });
      await connect(me, provider);
      fake.script = [
        {
          calls: [
            { name: 'create_project', input: {}, rawArguments: '{"name": "x' },
            { name: 'format_disk', input: {} },
          ],
        },
        { text: 'Sorry.' },
      ];
      const res = await ask(me, 'go');
      assert.deepEqual(res.end, { type: 'end', reason: 'done' }, provider);
      const sent = JSON.stringify(fake.requests.at(-1)!.body);
      assert.include(sent, 'not valid JSON');
      assert.include(sent, 'No tool named');
    }
  });

  test('stops after a fixed number of steps', async ({ assert }) => {
    const me = await makeUser();
    await connect(me);
    fake.respond = () => ({ calls: [{ name: 'list_projects', input: {} }] });
    const res = await ask(me, 'loop');
    assert.deepEqual(res.end, { type: 'end', reason: 'step_limit' });
    assert.lengthOf(fake.requests, 12);
  });

  test('closing the connection stops the run, keeps the text and frees the chat', async ({
    assert,
  }) => {
    const me = await makeUser();
    await connect(me);
    const { id } = await ask(me, 'hi');
    fake.script = [{ text: 'word '.repeat(200), slowMs: 20 }];
    const abort = new AbortController();
    const res = await fetch(`${api.url}/api/ai/conversations/${id}/messages`, {
      method: 'POST',
      headers: { Authorization: me.auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'long one' }),
      signal: abort.signal,
    });
    const reader = res.body!.getReader();
    await reader.read();

    const busy = await call(me, 'POST', `/api/ai/conversations/${id}/messages`, { content: 'x' });
    assert.equal(busy.status, 409);

    await new Promise((r) => setTimeout(r, 200));
    abort.abort();
    await reader.read().catch(() => {});
    await new Promise((r) => setTimeout(r, 300));

    const partial = await lastMessage(id);
    assert.equal(partial.role, 'assistant');
    assert.isAbove(partial.content.length, 0);
    assert.isBelow(partial.content.length, 900);
    assert.deepEqual((await ask(me, 'go on', id)).end, { type: 'end', reason: 'done' });
  });

  test('deleting a chat that is being answered ends the run quietly', async ({ assert }) => {
    const me = await makeUser();
    await connect(me);
    const { id } = await ask(me, 'hi');
    fake.script = [{ text: 'word '.repeat(60), slowMs: 20 }];
    const res = await fetch(`${api.url}/api/ai/conversations/${id}/messages`, {
      method: 'POST',
      headers: { Authorization: me.auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'long one' }),
    });
    assert.equal((await call(me, 'DELETE', `/api/ai/conversations/${id}`)).status, 200);
    const events = await res.text();
    assert.include(events, '"reason":"stopped"');
    assert.notInclude(events, '"type":"error"');
  });

  /* ---- found in review ---- */

  test('with automatic edits on, changes to who can see something still ask', async ({
    assert,
  }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    await connect(me);
    const { id } = await ask(me, 'hi');
    await call(me, 'PATCH', `/api/ai/conversations/${id}`, { autoApprove: true });
    fake.script = [
      { calls: [{ name: 'update_project', input: { projectId: project.id, isPublic: true } }] },
    ];
    assert.deepEqual((await ask(me, 'open it', id)).end, { type: 'end', reason: 'approval' });
    assert.isFalse((await Project.findOrFail(project.id)).isPublic);
    assert.equal((await lastMessage(id)).toolCalls![0]!.access, 'destructive');
  });

  test('turning automatic edits off works while the assistant is busy', async ({ assert }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    await connect(me);
    const { id } = await ask(me, 'hi');
    await call(me, 'PATCH', `/api/ai/conversations/${id}`, { autoApprove: true });
    const rename = (name: string) => ({
      calls: [{ name: 'update_project', input: { projectId: project.id, name } }],
    });
    let step = 0;
    fake.respond = async () => {
      if ((step += 1) === 1) return rename('One');
      await call(me, 'PATCH', `/api/ai/conversations/${id}`, { autoApprove: false });
      return rename('Two');
    };
    assert.deepEqual((await ask(me, 'rename', id)).end, { type: 'end', reason: 'approval' });
    assert.equal((await Project.findOrFail(project.id)).name, 'One');
  });

  test('a change after a delete waits with it, and then runs in order', async ({ assert }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    await connect(me);
    const { id } = await ask(me, 'hi');
    await call(me, 'PATCH', `/api/ai/conversations/${id}`, { autoApprove: true });
    const input = { projectId: project.id, method: 'GET', path: '/users' };
    const as = { authorization: me.auth };
    const old = JSON.parse((await executeTool('create_endpoint', input, as)).content);
    const endpointId = (old.endpoint ?? old).id;
    fake.script = [
      {
        calls: [
          { name: 'delete_endpoint', input: { endpointId } },
          { name: 'create_endpoint', input: { ...input, statusCode: 201 } },
        ],
      },
      { text: 'Done.' },
    ];
    await ask(me, 'replace it', id);
    const calls = (await lastMessage(id)).toolCalls!;
    assert.deepEqual(
      calls.map((c) => c.status),
      ['pending', 'pending']
    );
    await answer(me, id, { [calls[0]!.id]: true, [calls[1]!.id]: true });
    const left = await Endpoint.query().where('project_id', project.id);
    assert.deepEqual(
      left.map((e) => e.statusCode),
      [201]
    );
  });

  test('stopping right after sending is never missed', async ({ assert }) => {
    const me = await makeUser();
    await connect(me);
    fake.respond = async () => {
      await new Promise((r) => setTimeout(r, 30));
      return { calls: [{ name: 'list_projects', input: {} }] };
    };
    for (const delay of [3, 8, 15, 25]) {
      const { id } = await AiConversation.create({
        userId: me.user.id,
        title: 'x',
        autoApprove: false,
      });
      fake.requests = [];
      const abort = new AbortController();
      const sent = fetch(`${api.url}/api/ai/conversations/${id}/messages`, {
        method: 'POST',
        headers: { Authorization: me.auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 'go' }),
        signal: abort.signal,
      }).catch(() => {});
      await new Promise((r) => setTimeout(r, delay));
      abort.abort();
      await sent;
      await new Promise((r) => setTimeout(r, 250));
      assert.isBelow(fake.requests.length, 3, `stopped after ${delay} ms`);
      assert.isNull((await AiConversation.findOrFail(id)).lockedUntil);
    }
  });

  test('a late lock refresh does not lock a finished chat', async ({ assert }) => {
    const me = await makeUser();
    await connect(me);
    const { id } = await ask(me, 'hi');
    await AiQueries.extendLock(id, 60);
    assert.isNull((await AiConversation.findOrFail(id)).lockedUntil);
  });

  test('deleting a team says what goes with it', async ({ assert }) => {
    const me = await makeUser();
    await connect(me);
    fake.script = [{ calls: [{ name: 'delete_team', input: { teamId: me.user.id } }] }];
    const { id } = await ask(me, 'delete the team');
    assert.match((await lastMessage(id)).toolCalls![0]!.warning!, /projects/);
  });

  test('an empty Claude turn does not break the chat', async ({ assert }) => {
    const me = await makeUser();
    await connect(me);
    fake.script = [{ empty: true }, { text: 'Here.' }];
    const { id } = await ask(me, 'hi');
    assert.equal((await ask(me, 'still there?', id)).text, 'Here.');
  });

  test('call ids of one provider never reach another', async ({ assert }) => {
    const me = await makeUser();
    await connect(me, 'openrouter');
    const claude = await connect(me, 'anthropic', false);
    fake.script = [
      { calls: [{ name: 'list_projects', input: {} }], ids: ['functions.list_projects:0'] },
      { text: 'None.' },
      { text: 'Hello from Claude.' },
    ];
    const { id } = await ask(me, 'list');
    await call(me, 'PATCH', `/api/ai/connections/${claude.id}`, { isActive: true });
    assert.equal((await ask(me, 'hi', id)).text, 'Hello from Claude.');
  });

  test('a result cut inside an emoji stays valid', async ({ assert }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    await connect(me);
    const endpoint = await Endpoint.create({
      projectId: project.id,
      method: 'GET',
      path: '/emoji',
      statusCode: 200,
      responseBody: '😀'.repeat(20_000) as any,
      responseHeaders: {},
      delayMs: 0,
      isActive: true,
      createdBy: me.user.id,
    });
    for (const pad of ['', 'x']) {
      await endpoint.merge({ responseBody: (pad + '😀'.repeat(20_000)) as any }).save();
      await cache.flushAll().catch(() => {});
      fake.script = [
        { calls: [{ name: 'get_endpoint', input: { endpointId: endpoint.id } }] },
        { text: 'Long.' },
      ];
      assert.deepEqual((await ask(me, 'show it')).end, { type: 'end', reason: 'done' });
    }
  });

  test('a failed OpenAI reply shows what went wrong', async ({ assert }) => {
    const me = await makeUser();
    await connect(me, 'openai');
    fake.script = [{ failed: 'rate_limit_exceeded' }];
    const { end } = await ask(me, 'hi');
    assert.deepEqual(end, {
      type: 'error',
      message: 'ChatGPT rate limit or quota reached. Try again in a moment.',
    });
  });

  test('long lists are cut between rows and can be searched', async ({ assert }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    await Endpoint.createMany(
      Array.from({ length: 150 }, (_, i) => ({
        projectId: project.id,
        method: 'GET' as const,
        path: `/things/${i}/details`,
        statusCode: 200,
        responseBody: {},
        responseHeaders: {},
        delayMs: 0,
        isActive: true,
        createdBy: me.user.id,
      }))
    );
    const as = { authorization: me.auth };
    for (const [name, input, hint] of [
      ['list_endpoints', { projectId: project.id }, /of 150 rows.*search/],
      ['list_my_endpoints', {}, /there are more: cursor /],
    ] as const) {
      const all = await executeTool(name, input, as);
      const [rows, note] = all.content.split('\n');
      assert.isAbove(JSON.parse(rows!).length, 20);
      assert.match(note!, hint);
      for (const i of [0, 75, 149]) {
        const found = await executeTool(name, { ...input, search: `get /things/${i}/` }, as);
        assert.deepEqual(
          JSON.parse(found.content).map((e: any) => e.path),
          [`/things/${i}/details`]
        );
      }
    }
  });

  test('a first message that is refused leaves no empty chat', async ({ assert }) => {
    const me = await makeUser();
    await connect(me);
    fake.respond = () => ({ text: 'word '.repeat(40), slowMs: 20 });
    const running = [1, 2, 3].map((i) => ask(me, `chat ${i}`));
    await new Promise((r) => setTimeout(r, 150));
    assert.equal((await ask(me, 'one too many')).status, 429);
    await Promise.all(running);
    assert.lengthOf(await AiConversation.query().where('user_id', me.user.id), 3);
  });

  test('call_mock sends one content type, however the model writes it', async ({ assert }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    const as = { authorization: me.auth };
    const run = async (name: string, input: object) =>
      JSON.parse((await executeTool(name, input as any, as)).content);
    const made = await run('create_endpoint', {
      projectId: project.id,
      method: 'POST',
      path: '/login',
    });
    const scenario = await run('create_scenario', {
      endpointId: (made.endpoint ?? made).id,
      name: 'Bad password',
      statusCode: 401,
    });
    await run('create_rule', {
      scenarioId: (scenario.scenario ?? scenario).id,
      source: 'body',
      field: 'password',
      operator: 'equals',
      value: 'wrong',
    });
    const res = await run('call_mock', {
      slug: project.slug,
      method: 'POST',
      path: '/login',
      requestHeaders: { 'content-type': 'application/json' },
      requestBody: { password: 'wrong' },
    });
    assert.equal(res.status, 401);
  });

  test('an impersonation session can’t be renewed into a normal one', async ({ assert }) => {
    const me = await makeUser();
    assert.equal((await call(me, 'POST', '/api/auth/refresh')).status, 200);
    const admin = await makeUser(`impersonation:by:${me.user.id}`);
    assert.equal((await call(admin, 'POST', '/api/auth/refresh')).status, 403);
  });

  test('a plain-text body can be saved, listed and returned', async ({ assert }) => {
    const me = await makeUser();
    const project = await makeProject(me.user);
    const as = { authorization: me.auth };
    for (const responseBody of ['hello 😀', '123', 7, [1], null]) {
      const path = `/b${(n += 1)}`;
      const input = { projectId: project.id, method: 'GET', path, responseBody };
      assert.isTrue((await executeTool('create_endpoint', input, as)).ok);
      const res = await executeTool('call_mock', { slug: project.slug, method: 'GET', path }, as);
      assert.include(res.content, '"status":200');
      if (responseBody === 'hello 😀') assert.include(res.content, 'hello 😀');
    }
    const list = await executeTool('list_endpoints', { projectId: project.id }, as);
    assert.lengthOf(JSON.parse(list.content), 5);
  });
});
