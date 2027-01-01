import { test } from '@japa/runner';
import { DateTime } from 'luxon';
import { randomUUID } from 'node:crypto';
import testUtils from '@adonisjs/core/services/test_utils';
import User from '#models/user';
import RequestLog from '#models/request_log';
import ScheduledCall from '#models/scheduled_call';
import * as ProjectService from '#services/project_service';
import * as EndpointService from '#services/endpoint_service';
import * as ScenarioService from '#services/scenario_service';

/** GET /api/projects/:id/endpoints/status: the labels on the project page. */
test.group('endpoint status', (group) => {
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

  const log = (projectId: string, endpointId: string, at: DateTime) =>
    RequestLog.create({
      projectId,
      endpointId,
      method: 'GET',
      path: '/x',
      statusCode: 200,
      duration: 1,
      createdAt: at,
    });

  const once = (projectId: string, endpointId: string, runAt: DateTime) =>
    ScheduledCall.create({
      projectId,
      endpointId,
      method: 'GET',
      path: '/x',
      requestHeaders: {},
      mode: 'once',
      runAt,
      isActive: true,
      schedulerJobId: `test-${randomUUID()}`,
      tokenHash: randomUUID().replaceAll('-', '').padEnd(64, '0'),
    });

  const schedule = (projectId: string, endpointId: string, isActive: boolean) =>
    ScheduledCall.create({
      projectId,
      endpointId,
      method: 'GET',
      path: '/x',
      requestHeaders: {},
      mode: 'repeat',
      intervalSeconds: 60,
      isActive,
      schedulerJobId: `test-${randomUUID()}`,
      tokenHash: randomUUID().replaceAll('-', '').padEnd(64, '0'),
    });

  test('reports active scenario, newest hit and active scheduled calls', async ({ assert }) => {
    const me = await makeUser();
    const project = await ProjectService.createProject(me.id, { name: 'Status' });
    const quiet = await EndpointService.createEndpoint(project.id, me.id, {
      method: 'GET',
      path: '/quiet',
    });
    const busy = await EndpointService.createEndpoint(project.id, me.id, {
      method: 'GET',
      path: '/busy',
    });

    await ScenarioService.createScenario(busy.id, me.id, { name: 'not active', statusCode: 201 });
    const live = await ScenarioService.createScenario(busy.id, me.id, {
      name: 'down',
      statusCode: 503,
    });
    await ScenarioService.activateScenario(live.id, me.id);

    const newest = DateTime.now().minus({ minutes: 2 }).startOf('second');
    await log(project.id, busy.id, newest.minus({ hours: 3 }));
    await log(project.id, busy.id, newest);

    await schedule(project.id, busy.id, true);
    await schedule(project.id, busy.id, true);
    await schedule(project.id, busy.id, false); // paused: not counted
    await once(project.id, busy.id, DateTime.now().minus({ hours: 1 })); // over: not counted

    const rows = await EndpointService.statusForProject(project.id, me.id);
    const byId = Object.fromEntries(rows.map((r) => [r.endpointId, r]));

    assert.deepEqual(byId[quiet.id], {
      endpointId: quiet.id,
      activeScenario: null,
      lastHitAt: null,
      activeScheduledCalls: 0,
    });
    assert.deepEqual(byId[busy.id].activeScenario, { id: live.id, name: 'down' });
    assert.equal(byId[busy.id].lastHitAt, newest.toUTC().toISO({ suppressMilliseconds: false }));
    assert.equal(byId[busy.id].activeScheduledCalls, 2);
  });

  test('an empty project returns []', async ({ assert }) => {
    const me = await makeUser();
    const project = await ProjectService.createProject(me.id, { name: 'Empty' });
    assert.deepEqual(await EndpointService.statusForProject(project.id, me.id), []);
  });

  test("someone else's project is refused", async ({ assert }) => {
    const owner = await makeUser();
    const stranger = await makeUser();
    const project = await ProjectService.createProject(owner.id, { name: 'Private' });
    await assert.rejects(() => EndpointService.statusForProject(project.id, stranger.id));
  });
});
