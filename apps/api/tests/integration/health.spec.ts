import { test } from '@japa/runner';
import { startApi } from '../helpers/api_server.js';

test.group('health', () => {
  test('says whether the database and the cache answer', async ({ assert, cleanup }) => {
    const api = await startApi();
    cleanup(api.stop);
    const response = await fetch(`${api.url}/health/ready`);
    const body = (await response.json()) as Record<string, string>;
    assert.equal(response.status, 200);
    assert.equal(body.database, 'up');
    assert.include(['up', 'down'], body.cache);
  });
});
