import { test } from '@japa/runner';
import router from '@adonisjs/core/services/router';
import { buildDocument } from '#services/api_docs_service';
import { TOOLS } from '#services/ai/tools';

type Doc = { paths: Record<string, Record<string, any>> };

/** The tool list is written by hand; these catch it drifting away from the real API. */
test.group('AI tools vs the API', (group) => {
  group.setup(() => router.commit());

  const api = TOOLS.filter((t) => t.name !== 'call_mock');
  const anonymous = (path: string) => path.replace(/:\w+|\{\w+\}/g, ':');

  async function operations() {
    const doc = (await buildDocument()) as Doc;
    const found = new Map<string, any>();
    for (const [path, verbs] of Object.entries(doc.paths)) {
      for (const [verb, op] of Object.entries(verbs)) {
        found.set(`${verb.toUpperCase()} ${anonymous(path)}`, op);
      }
    }
    return found;
  }

  test('every tool calls a route that exists and needs sign-in', async ({ assert }) => {
    const found = await operations();
    // Public in the router, gated by visibility inside the controller. Not used as tools.
    for (const tool of api) {
      const op = found.get(`${tool.method} ${anonymous(tool.path)}`);
      assert.exists(op, `${tool.name}: no route ${tool.method} ${tool.path}`);
      assert.deepEqual(op.security, [{ bearer: [] }], `${tool.name} must need sign-in`);
      if (tool.target) {
        const key = `GET ${anonymous(tool.target.path)}`;
        assert.isTrue(found.has(key), `${tool.name}: no route ${key}`);
      }
    }
  });

  test('tool inputs match the route’s validator', async ({ assert }) => {
    const found = await operations();
    for (const tool of api.filter((t) => t.method !== 'GET')) {
      const schema = found.get(`${tool.method} ${anonymous(tool.path)}`).requestBody?.content[
        'application/json'
      ].schema;
      if (!schema) continue;
      const input = tool.inputSchema as { properties: object; required: string[] };
      const inPath = [...tool.path.matchAll(/:(\w+)/g)].map((m) => m[1]!);
      const sent = Object.keys(input.properties).filter((k) => !inPath.includes(k));
      // Scheduled calls take projectId only to look up the name shown for approval.
      const accepted = [...Object.keys(schema.properties), 'projectId'];
      assert.includeMembers(accepted, sent, `${tool.name} sends unknown fields`);
      assert.includeMembers(input.required, schema.required ?? [], `${tool.name} required`);
    }
  });

  test('path params are required inputs, and names are unique', ({ assert }) => {
    assert.lengthOf(new Set(TOOLS.map((t) => t.name)), TOOLS.length);
    for (const tool of TOOLS) {
      const input = tool.inputSchema as { properties: object; required: string[] };
      const params = [
        ...tool.path.matchAll(/:(\w+)/g),
        ...(tool.target?.path ?? '').matchAll(/:(\w+)/g),
      ].map((m) => m[1]!);
      assert.includeMembers(input.required, params, tool.name);
      assert.includeMembers(Object.keys(input.properties), input.required, tool.name);
      assert.match(tool.name, /^[a-z_]{1,64}$/);
    }
  });

  test('deletes and access changes always ask; only GETs run unasked', ({ assert }) => {
    for (const tool of TOOLS) {
      if (tool.access === 'read') assert.equal(tool.method, 'GET', tool.name);
      if (tool.method === 'DELETE') assert.equal(tool.access, 'destructive', tool.name);
      if (/role|member|invite|restore/.test(tool.name) && tool.access !== 'read') {
        assert.equal(tool.access, 'destructive', tool.name);
      }
    }
    for (const forbidden of ['/api/auth', '/api/admin', '/api/ai', 'transfer-ownership']) {
      assert.isFalse(
        TOOLS.some((t) => t.path.includes(forbidden)),
        forbidden
      );
    }
  });
});
