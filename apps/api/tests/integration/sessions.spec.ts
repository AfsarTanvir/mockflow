import { test } from '@japa/runner';
import { Secret } from '@adonisjs/core/helpers';
import db from '@adonisjs/lucid/services/db';
import testUtils from '@adonisjs/core/services/test_utils';
import User from '#models/user';
import * as AuthService from '#services/auth_service';

test.group('sessions', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction());

  let n = 0;
  const makeUser = () =>
    User.create({
      name: 'U',
      email: `ses-${Date.now()}-${(n += 1)}@test.local`,
      password: 'secret12345',
      emailVerified: true,
    });
  const verify = (token: string) => User.accessTokens.verify(new Secret(token));
  const works = async (token: string) => (await verify(token)) !== null;

  test('renewing a session ends the old token and no other', async ({ assert }) => {
    const user = await makeUser();
    const other = await AuthService.issueAccessToken(user);
    const old = await AuthService.issueAccessToken(user);
    const renewed = await AuthService.renewAccessToken(user, (await verify(old))!.identifier);

    assert.isFalse(await works(old));
    assert.isTrue(await works(renewed));
    assert.isTrue(await works(other));
  });

  test('a new password signs out every other session', async ({ assert }) => {
    const user = await makeUser();
    const stranger = await AuthService.issueAccessToken(await makeUser());
    const here = await AuthService.issueAccessToken(user);
    const elsewhere = await AuthService.issueAccessToken(user);
    const session = (await verify(here))!.identifier;

    await AuthService.updateProfile(user, { name: 'New name' }, session);
    assert.isTrue(await works(elsewhere));

    const change = { currentPassword: 'secret12345', newPassword: 'another12345' };
    await AuthService.updateProfile(user, change, session);
    assert.isTrue(await works(here));
    assert.isFalse(await works(elsewhere));
    assert.isTrue(await works(stranger));
  });

  test('expired tokens are cleared out when someone signs in', async ({ assert }) => {
    const gone = await makeUser();
    await User.accessTokens.create(gone, ['*'], { expiresIn: '-1 hour' });
    await AuthService.issueAccessToken(await makeUser());
    assert.lengthOf(await db.from('auth_access_tokens').where('tokenable_id', gone.id), 0);
  });
});
