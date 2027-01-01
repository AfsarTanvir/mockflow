import { test } from '@japa/runner';
import * as cache from '#services/cache_service';

/** A load that began before a change must not put the old value back. (Requires Redis.) */
test.group('cache, a change during a load', (group) => {
  group.setup(async () => {
    await cache.isConnected();
    await new Promise((r) => setTimeout(r, 150));
  });
  group.each.setup(async () => {
    await cache.flushAll();
    return async () => void (await cache.flushAll());
  });

  const KEY = 'probe:race';
  const changes: [string, () => Promise<unknown>][] = [
    ['delete', () => cache.del(KEY)],
    ['scope purge', () => cache.purgeTag('project:race')],
    ['section clear', () => cache.delByPrefix('probe:')],
  ];

  for (const [name, change] of changes) {
    test(`the old value is not stored after a ${name}`, async ({ assert }) => {
      let finish!: (value: string) => void;
      let began!: () => void;
      const loading = new Promise<void>((resolve) => (began = resolve));
      const slow = cache.remember(
        KEY,
        60,
        () => {
          began();
          return new Promise<string>((resolve) => (finish = resolve));
        },
        { tags: ['project:race'] }
      );
      await loading;
      await change();

      // Someone asking now doesn't wait for the old load either.
      assert.equal(await cache.remember(KEY, 60, async () => 'new'), 'new');
      finish('old');
      assert.equal(await slow, 'old');
      assert.equal(await cache.get(KEY), 'new');
    });
  }

  test('without a change the value is stored, with its tags', async ({ assert }) => {
    await cache.remember(KEY, 60, async () => 'v', { tags: ['project:race'] });
    assert.equal(await cache.get(KEY), 'v');
    assert.deepEqual(await cache.tagMembers('project:race'), [KEY]);
    assert.equal(await cache.remember(KEY, 60, async () => 'other'), 'v');
  });
});
