import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { test } from '@japa/runner';
import testUtils from '@adonisjs/core/services/test_utils';
import Profile from '#models/profile';
import User from '#models/user';
import * as AuthService from '#services/auth_service';
import * as AvatarService from '#services/avatar_service';
import * as CompanyService from '#services/company_service';
import * as ProfileService from '#services/profile_service';

test.group('stored avatars', (group) => {
  const files: string[] = [];
  group.each.setup(() => testUtils.db().withGlobalTransaction());
  group.teardown(async () => {
    for (const file of files) await rm(file, { force: true });
  });

  /** A stored image: its address, and whether its file is still there. */
  async function image() {
    const name = `${randomUUID()}.png`;
    const file = AvatarService.resolveServePath(name)!;
    files.push(file);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, 'x');
    return { url: `http://localhost:3333/uploads/avatars/${name}`, kept: () => existsSync(file) };
  }

  const makeUser = (avatarUrl: string | null = null) =>
    User.create({
      name: 'U',
      email: `av-${randomUUID()}@test.local`,
      password: 'secret12345',
      emailVerified: true,
      avatarUrl,
    });

  test('a replaced image is deleted', async ({ assert }) => {
    const old = await image();
    const user = await makeUser(old.url);
    await AuthService.updateProfile(user, { name: 'New name' });
    assert.isTrue(old.kept());
    await AuthService.updateProfile(user, { avatarUrl: null });
    assert.isFalse(old.kept());
  });

  test("nobody can delete a picture that is someone else's", async ({ assert }) => {
    const theirs = await image();
    await makeUser(theirs.url);
    const user = await makeUser();
    for (const url of [theirs.url, theirs.url.replace('localhost:3333', 'example.com')]) {
      await AuthService.updateProfile(user, { avatarUrl: url });
      await AuthService.updateProfile(user, { avatarUrl: null });
      assert.isTrue(theirs.kept());
    }
  });

  test('a company profile keeps the picture it started with', async ({ assert }) => {
    const shared = await image();
    const user = await makeUser(shared.url);
    const { profile } = await CompanyService.createCompany(user.id, { name: 'Avatars' });
    assert.equal(profile.avatarUrl, shared.url);

    await AuthService.updateProfile(user, { avatarUrl: null });
    assert.isTrue(shared.kept());
    await ProfileService.updateProfile(profile.id, { avatarUrl: null });
    assert.isFalse(shared.kept());
    assert.isNull((await Profile.findOrFail(profile.id)).avatarUrl);
  });

  test("removing a company's picture deletes its file", async ({ assert }) => {
    const logo = await image();
    const avatar = await image();
    const user = await makeUser();
    const { company } = await CompanyService.createCompany(user.id, {
      name: 'Avatars',
      logoUrl: logo.url,
      avatarUrl: avatar.url,
    });
    await CompanyService.updateCompany(company.id, { name: 'Renamed', logoUrl: null });
    assert.deepEqual([logo.kept(), avatar.kept()], [false, true]);
    await CompanyService.updateCompany(company.id, { avatarUrl: null });
    assert.isFalse(avatar.kept());
  });
});
