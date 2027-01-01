import { test } from '@japa/runner';
import { Exception } from '@adonisjs/core/exceptions';
import testUtils from '@adonisjs/core/services/test_utils';
import HttpExceptionHandler from '#app/exceptions/handler';

class InProduction extends HttpExceptionHandler {
  protected debug = false;
}

test.group('errors in production', () => {
  const answer = async (error: unknown) => {
    const ctx = await testUtils.createHttpContext();
    ctx.request.request.headers.accept = 'application/json';
    await new InProduction().handle(error, ctx);
    return { status: ctx.response.getStatus(), body: JSON.stringify(ctx.response.getBody()) };
  };

  test('an unexpected one is not described to the caller', async ({ assert }) => {
    const { status, body } = await answer(new Error('insert into "users" ("email") failed'));
    assert.equal(status, 500);
    assert.notInclude(body, 'insert into');
  });

  test('one the caller can act on is', async ({ assert }) => {
    const { status, body } = await answer(new Exception('Too big', { status: 413 }));
    assert.equal(status, 413);
    assert.include(body, 'Too big');
  });
});
