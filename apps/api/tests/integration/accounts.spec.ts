import { test } from '@japa/runner';
import db from '@adonisjs/lucid/services/db';
import testUtils from '@adonisjs/core/services/test_utils';
import User from '#models/user';
import * as AuthService from '#services/auth_service';
import * as UserTokenQueries from '#queries/user_token_queries';
import { registerValidator } from '#validators/auth_validator';

test.group('accounts', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction());

  let n = 0;
  const address = () => `acc-${Date.now()}-${(n += 1)}@test.local`;
  const makeUser = (email = address()) =>
    User.create({ name: 'U', email, password: 'secret12345', emailVerified: false });

  test('an email address is one account, whatever its case', async ({ assert }) => {
    const email = address();
    const input = { name: 'Ann', email: email.toUpperCase(), password: 'secret12345' };
    const data = await registerValidator.validate(input);
    assert.equal(data.email, email);
    const { user } = await AuthService.register(data);

    await assert.rejects(() => registerValidator.validate({ ...input, email }));
    await assert.rejects(() => AuthService.register({ ...input, email }), /already registered/);
    const again = await AuthService.login(email.toUpperCase(), 'secret12345');
    assert.equal(again.user.id, user.id);
  });

  test('two older accounts that differ only in case can both sign in', async ({ assert }) => {
    const email = address();
    const lower = await makeUser(email);
    const upper = await makeUser(email.toUpperCase());
    assert.equal((await AuthService.login(email, 'secret12345')).user.id, lower.id);
    assert.equal((await AuthService.login(email.toUpperCase(), 'secret12345')).user.id, upper.id);
  });

  test('an emailed link works once, and its token is not in the database', async ({ assert }) => {
    const user = await makeUser();
    const token = await UserTokenQueries.issue(user.id, 'verify_email', { hours: 24 });
    const [row] = await db.from('user_tokens').where('user_id', user.id);
    assert.notEqual(row.token, token);
    await assert.rejects(() => AuthService.verifyEmail(row.token), /Invalid verification link/);

    await AuthService.verifyEmail(token);
    await user.refresh();
    assert.isTrue(user.emailVerified);
    await assert.rejects(() => AuthService.verifyEmail(token), /Invalid verification link/);
  });

  test('a new reset link replaces the earlier one, and a used one is gone', async ({ assert }) => {
    const user = await makeUser();
    const first = await UserTokenQueries.issue(user.id, 'reset_password', { hours: 1 });
    const second = await UserTokenQueries.issue(user.id, 'reset_password', { hours: 1 });
    await assert.rejects(() => AuthService.resetPassword(first, 'another12345'), /invalid/);
    await AuthService.resetPassword(second, 'another12345');
    await assert.rejects(() => AuthService.resetPassword(second, 'third-12345'), /invalid/);
    assert.equal((await AuthService.login(user.email, 'another12345')).user.id, user.id);
  });
});
