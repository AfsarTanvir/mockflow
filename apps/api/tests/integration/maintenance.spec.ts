import { randomUUID } from 'node:crypto';
import { test } from '@japa/runner';
import { DateTime } from 'luxon';
import testUtils from '@adonisjs/core/services/test_utils';
import db from '@adonisjs/lucid/services/db';
import env from '#start/env';
import Project from '#models/project';
import RequestLog from '#models/request_log';
import User from '#models/user';
import * as AuthService from '#services/auth_service';
import { prune } from '#services/maintenance_service';

test.group('deleting old rows', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction());

  test('old and extra request logs and expired tokens go, the rest stays', async ({ assert }) => {
    env.set('REQUEST_LOG_MAX_PER_PROJECT', 3);
    const owner = await User.create({
      name: 'U',
      email: `mt-${randomUUID()}@test.local`,
      password: 'secret12345',
      emailVerified: true,
    });
    const project = () =>
      Project.create({
        name: 'P',
        slug: `mt-${randomUUID()}`,
        basePath: '/',
        ownerId: owner.id,
        isPublic: true,
        settings: { cors: true, log_requests: true, global_headers: {} },
      });
    const [busy, quiet] = [await project(), await project()];
    const log = (projectId: string, path: string, daysAgo: number) =>
      RequestLog.create({
        projectId,
        method: 'GET',
        path,
        statusCode: 200,
        duration: 1,
        createdAt: DateTime.now().minus({ days: daysAgo }),
      });
    for (let i = 0; i < 5; i++) await log(busy.id, `/${i}`, i);
    await log(quiet.id, '/new', 29);
    await log(quiet.id, '/old', 31);
    await AuthService.issueAccessToken(owner);
    await AuthService.issueAccessToken(owner);
    const newest = await db.from('auth_access_tokens').where('tokenable_id', owner.id).first();
    await db
      .from('auth_access_tokens')
      .where('id', newest.id)
      .update({ expires_at: DateTime.now().minus({ hours: 1 }).toJSDate() });

    await prune();

    const paths = async (id: string) =>
      (await RequestLog.query().where('project_id', id).orderBy('created_at', 'desc')).map(
        (l) => l.path
      );
    assert.deepEqual(await paths(busy.id), ['/0', '/1', '/2']);
    assert.deepEqual(await paths(quiet.id), ['/new']);
    const tokens = await db.from('auth_access_tokens').where('tokenable_id', owner.id);
    assert.lengthOf(tokens, 1);
  }).teardown(() => env.set('REQUEST_LOG_MAX_PER_PROJECT', 10_000));
});
