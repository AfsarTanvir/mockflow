import { test } from '@japa/runner';
import { DateTime } from 'luxon';
import testUtils from '@adonisjs/core/services/test_utils';
import RequestLog from '#models/request_log';
import User from '#models/user';
import * as ProjectService from '#services/project_service';
import * as EndpointService from '#services/endpoint_service';
import * as OverviewService from '#services/overview_service';

/** GET /api/overview: the numbers on the dashboard's first page. */
test.group('dashboard overview', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction());

  let n = 0;
  const makeUser = () => {
    const id = `${Date.now()}-${(n += 1)}`;
    return User.create({
      name: `U ${id}`,
      email: `ov-${id}@test.local`,
      password: 'secret12345',
      emailVerified: true,
    });
  };
  const log = (projectId: string, at: DateTime, statusCode = 200, duration = 10) =>
    RequestLog.create({
      projectId,
      endpointId: null,
      method: 'GET',
      path: '/a',
      statusCode,
      duration,
      createdAt: at,
    });

  test('a new account gets zeros and 14 quiet days', async ({ assert }) => {
    const me = await makeUser();
    const o = await OverviewService.forUser(me.id);
    assert.deepEqual(o.totals, {
      projects: 0,
      endpoints: 0,
      activeEndpoints: 0,
      requests: 0,
      errors: 0,
      averageMs: null,
    });
    assert.lengthOf(o.traffic, 14);
    assert.equal(o.traffic[13].date, DateTime.utc().toISODate());
    assert.deepEqual(o.latest, []);
  });

  test('adds up my projects and leaves out other people and old requests', async ({ assert }) => {
    const me = await makeUser();
    const other = await makeUser();
    const a = await ProjectService.createProject(me.id, { name: 'Alpha' });
    const b = await ProjectService.createProject(me.id, { name: 'Beta' });
    const theirs = await ProjectService.createProject(other.id, { name: 'Theirs' });
    await EndpointService.createEndpoint(a.id, me.id, { method: 'GET', path: '/a' });
    const off = await EndpointService.createEndpoint(b.id, me.id, { method: 'GET', path: '/b' });
    await EndpointService.toggleEndpoint(off.id, me.id);

    const now = DateTime.utc();
    await log(a.id, now.minus({ seconds: 2 }), 200, 10);
    await log(b.id, now.minus({ seconds: 1 }), 404, 30);
    await log(a.id, now.minus({ days: 20 }));
    await log(theirs.id, now);

    const o = await OverviewService.forUser(me.id, 'UTC');
    assert.deepEqual(o.totals, {
      projects: 2,
      endpoints: 2,
      activeEndpoints: 1,
      requests: 2,
      errors: 1,
      averageMs: 20,
    });
    assert.deepEqual(o.endpointsByProject, { [a.id]: 1, [b.id]: 1 });
    assert.deepEqual(
      o.latest.map((l) => l.project.name),
      ['Beta', 'Alpha', 'Alpha']
    );
  });

  test("counts a request on the viewer's day, not the server's", async ({ assert }) => {
    const me = await makeUser();
    const p = await ProjectService.createProject(me.id, { name: 'Alpha' });
    // 20:30 UTC two days ago is already the next day in Dhaka (UTC+6).
    const at = DateTime.utc().minus({ days: 2 }).set({ hour: 20, minute: 30 });
    await log(p.id, at);

    const day = async (tz: string) =>
      (await OverviewService.forUser(me.id, tz)).traffic.find((t) => t.requests)?.date;
    assert.equal(await day('UTC'), at.toISODate());
    assert.equal(await day('Asia/Dhaka'), at.plus({ days: 1 }).toISODate());
    // The old name browsers still report for Asia/Kolkata (UTC+5:30); PostgreSQL may not know it.
    assert.equal(await day('Asia/Calcutta'), at.plus({ days: 1 }).toISODate());
    assert.equal(await day('Not/AZone'), at.toISODate());
  });
});
