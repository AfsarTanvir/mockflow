import { test } from '@japa/runner';
import { DateTime } from 'luxon';
import { Secret } from '@adonisjs/core/helpers';
import testUtils from '@adonisjs/core/services/test_utils';
import db from '@adonisjs/lucid/services/db';
import User from '#models/user';

test.group('access tokens', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction());

  let n = 0;
  async function issue() {
    const email = `at-${Date.now()}-${(n += 1)}@test.local`;
    const user = await User.create({ name: 'U', email, password: 'secret12345' });
    const token = await User.accessTokens.create(user);
    const row = () => db.from('auth_access_tokens').where('id', String(token.identifier));
    return {
      user,
      value: token.value!.release(),
      set: (values: Record<string, Date>) => row().update(values),
      lastUsed: async () => (await row().firstOrFail()).last_used_at as Date | null,
    };
  }
  const verify = (value: string) => User.accessTokens.verify(new Secret(value));
  const ago = (minutes: number) => DateTime.now().minus({ minutes }).toJSDate();

  test('using a token is noted at most once every five minutes', async ({ assert }) => {
    const { user, value, set, lastUsed } = await issue();
    assert.equal((await verify(value))?.tokenableId, user.id);
    assert.instanceOf(await lastUsed(), Date);

    const recent = ago(4);
    await set({ last_used_at: recent });
    assert.isNotNull(await verify(value));
    assert.deepEqual(await lastUsed(), recent);

    await set({ last_used_at: ago(6) });
    assert.isNotNull(await verify(value));
    assert.isAbove((await lastUsed())!.getTime(), recent.getTime());
  });

  test('a made-up secret or an expired token is refused and leaves no trace', async ({
    assert,
  }) => {
    const { value, set, lastUsed } = await issue();
    const secret = Buffer.from('x'.repeat(40)).toString('base64url');
    assert.isNull(await verify(`${value.split('.')[0]}.${secret}`));
    await set({ expires_at: ago(1) });
    assert.isNull(await verify(value));
    assert.isNull(await verify('nonsense'));
    assert.isNull(await lastUsed());
  });
});
