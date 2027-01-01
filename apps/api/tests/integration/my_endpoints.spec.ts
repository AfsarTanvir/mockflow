import { test } from '@japa/runner';
import testUtils from '@adonisjs/core/services/test_utils';
import User from '#models/user';
import Endpoint from '#models/endpoint';
import * as ProjectService from '#services/project_service';
import * as EndpointService from '#services/endpoint_service';

/** GET /api/endpoints: the endpoints of the user's own (personal) projects only. */
test.group('endpoints across my projects', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction());

  let n = 0;
  const makeUser = () => {
    const id = `${Date.now()}-${(n += 1)}`;
    return User.create({
      name: `U ${id}`,
      email: `u-${id}@test.local`,
      password: 'secret12345',
      emailVerified: true,
    });
  };

  test('lists every endpoint of my projects, with its project, newest first', async ({
    assert,
  }) => {
    const me = await makeUser();
    const a = await ProjectService.createProject(me.id, { name: 'Alpha' });
    const b = await ProjectService.createProject(me.id, { name: 'Beta' });
    await EndpointService.createEndpoint(a.id, me.id, { method: 'GET', path: '/a' });
    await new Promise((r) => setTimeout(r, 5));
    await EndpointService.createEndpoint(b.id, me.id, { method: 'POST', path: '/b' });

    const { data: list, meta } = await EndpointService.listForUser(me.id);
    assert.deepEqual(
      list.map((e) => [e.path, e.project.name]),
      [
        ['/b', 'Beta'],
        ['/a', 'Alpha'],
      ]
    );
    assert.equal(list[0].project.userRole, 'owner');
    assert.isFalse(meta.hasMore);
    assert.notProperty(list[0], 'responseBody');
    assert.notProperty(list[0], 'responseHeaders');
  });

  test("doesn't include other people's endpoints", async ({ assert }) => {
    const me = await makeUser();
    const other = await makeUser();
    const theirs = await ProjectService.createProject(other.id, { name: 'Theirs' });
    await EndpointService.createEndpoint(theirs.id, other.id, { method: 'GET', path: '/x' });

    const { data, meta } = await EndpointService.listForUser(me.id);
    assert.deepEqual(data, []);
    assert.isNull(meta.nextCursor);
  });

  test('pages through all of them once, also when they were created at the same moment', async ({
    assert,
  }) => {
    const me = await makeUser();
    const project = await ProjectService.createProject(me.id, { name: 'Many' });
    await Endpoint.createMany(
      Array.from({ length: 7 }, (_, i) => ({
        projectId: project.id,
        method: 'GET' as const,
        path: `/n/${i}`,
      }))
    );

    const seen: unknown[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = await EndpointService.listForUser(me.id, { limit: 3, cursor });
      seen.push(...page.data.map((e) => e.path));
      cursor = page.meta.nextCursor ?? undefined;
      pages += 1;
    } while (cursor && pages < 10);
    assert.equal(pages, 3);
    assert.sameMembers(
      seen,
      Array.from({ length: 7 }, (_, i) => `/n/${i}`)
    );
  });

  test('searches the method, the mock path and the project name, word by word', async ({
    assert,
  }) => {
    const me = await makeUser();
    const shop = await ProjectService.createProject(me.id, { name: 'Shop', basePath: '/v2' });
    const blog = await ProjectService.createProject(me.id, { name: 'Blog', basePath: '/' });
    for (const [project, method, path] of [
      [shop, 'GET', '/user_list'],
      [shop, 'POST', '/userXlist'],
      [blog, 'GET', '/posts'],
    ] as const) {
      await EndpointService.createEndpoint(project.id, me.id, { method, path });
    }
    const find = async (search?: string, method?: string) => {
      const { data } = await EndpointService.listForUser(me.id, { search, method });
      return data.map((e) => e.path).sort();
    };

    assert.deepEqual(await find('get /USER'), ['/user_list']);
    assert.deepEqual(await find('/v2/user_'), ['/user_list'], '_ is not a wildcard');
    assert.deepEqual(await find('%'), []);
    assert.deepEqual(await find(`/mock/${blog.slug}/posts`), ['/posts']);
    assert.deepEqual(await find('blog'), ['/posts']);
    assert.deepEqual(await find(undefined, 'POST'), ['/userXlist']);
    assert.deepEqual(await find('blog', 'POST'), []);
  });
});
