import { readdir } from 'node:fs/promises';
import { test } from '@japa/runner';
import app from '@adonisjs/core/services/app';

test.group('seeders', () => {
  test('none of them runs in production', async ({ assert }) => {
    const files = await readdir(app.makePath('database/seeders'));
    assert.isNotEmpty(files);
    for (const file of files) {
      const { default: Seeder } = await import(app.makeURL(`database/seeders/${file}`).href);
      assert.sameMembers(Seeder.environment, ['development', 'test'], file);
      assert.include(Seeder.environment, app.nodeEnvironment, file);
    }
  });
});
