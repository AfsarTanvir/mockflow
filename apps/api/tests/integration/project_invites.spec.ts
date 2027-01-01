import { test } from '@japa/runner';
import { DateTime } from 'luxon';
import testUtils from '@adonisjs/core/services/test_utils';
import User from '#models/user';
import TeamMember from '#models/team_member';
import * as InviteService from '#services/invite_service';
import * as ProjectService from '#services/project_service';
import * as ProjectTeamService from '#services/project_team_service';

test.group('project invites', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction());

  let n = 0;
  const makeUser = (email: string, emailVerified: boolean) =>
    User.create({ name: 'U', email, password: 'secret12345', emailVerified });
  const setup = async () => {
    const id = `${Date.now()}-${(n += 1)}`;
    const owner = await makeUser(`inv-o-${id}@test.local`, true);
    const project = await ProjectService.createProject(owner.id, { name: 'Alpha' });
    const invite = await ProjectTeamService.invite(project.id, owner.id, owner.name, {
      email: `Inv-${id}@Test.local`,
      role: 'member',
    });
    return { owner, project, invite, email: `inv-${id}@test.local` };
  };

  test('an unverified account neither sees nor accepts an invite', async ({ assert }) => {
    const { invite, email } = await setup();
    const user = await makeUser(email, false);

    assert.deepEqual(await InviteService.listPendingForUser(user), []);
    await assert.rejects(() => InviteService.accept(invite.token, user), /Verify your email/);
    assert.isNull(await TeamMember.findBy('user_id', user.id));
  });

  test('a verified account does both, whatever the capitals', async ({ assert }) => {
    const { project, invite, email } = await setup();
    const user = await makeUser(email.toUpperCase(), true);

    const pending = await InviteService.listPendingForUser(user);
    assert.deepEqual(
      pending.map((i) => i.token),
      [invite.token]
    );
    assert.deepEqual(await InviteService.accept(invite.token, user), { projectId: project.id });
  });

  test('someone else cannot accept, and the same address is not invited twice', async ({
    assert,
  }) => {
    const { owner, project, invite, email } = await setup();
    await assert.rejects(() => InviteService.accept(invite.token, owner), /different email/);
    await assert.rejects(
      () => ProjectTeamService.invite(project.id, owner.id, owner.name, { email, role: 'member' }),
      /already pending/
    );
  });

  test('declining removes the invite, and they can be invited again', async ({ assert }) => {
    const { owner, project, invite, email } = await setup();
    const user = await makeUser(email, false);

    await assert.rejects(() => InviteService.decline(invite.token, user), /Verify your email/);
    await user.merge({ emailVerified: true }).save();
    await assert.rejects(() => InviteService.decline(invite.token, owner), /different email/);
    await InviteService.decline(invite.token, user);

    assert.deepEqual(await InviteService.listPendingForUser(user), []);
    await assert.rejects(() => InviteService.accept(invite.token, user), /withdrawn/);
    assert.isNull(await TeamMember.findBy('user_id', user.id));
    await ProjectTeamService.invite(project.id, owner.id, owner.name, { email, role: 'member' });
    assert.lengthOf(await InviteService.listPendingForUser(user), 1);
  });

  test('only the owner invites admins, and only admins see the tokens', async ({ assert }) => {
    const { owner, project, email } = await setup();
    const join = async (role: 'admin' | 'viewer') => {
      const user = await makeUser(`${role}-${email}`, true);
      await TeamMember.create({
        projectId: project.id,
        userId: user.id,
        role,
        invitedAt: DateTime.now(),
      });
      return user;
    };
    const [admin, viewer] = [await join('admin'), await join('viewer')];
    const ask = (by: User, role: 'admin' | 'member') =>
      ProjectTeamService.invite(project.id, by.id, by.name, { email: `${role}2-${email}`, role });

    await assert.rejects(() => ask(admin, 'admin'), /Only the owner/);
    await ask(admin, 'member');
    await ask(owner, 'admin');
    const tokens = async (user: User) =>
      (await ProjectTeamService.listTeam(project.id, user.id)).invites.map((i) => i.token !== null);
    assert.deepEqual(await tokens(admin), [true, true, true]);
    assert.deepEqual(await tokens(viewer), [false, false, false]);
  });

  test('an invite runs out, and can then be sent again', async ({ assert }) => {
    const { owner, project, invite, email } = await setup();
    const user = await makeUser(email, true);
    await invite.merge({ expiresAt: DateTime.now().minus({ minutes: 1 }) }).save();

    assert.deepEqual(await InviteService.listPendingForUser(user), []);
    await assert.rejects(() => InviteService.getByToken(invite.token), /expired/);
    await assert.rejects(() => InviteService.accept(invite.token, user), /expired/);
    const again = await ProjectTeamService.invite(project.id, owner.id, owner.name, {
      email,
      role: 'viewer',
    });
    await InviteService.accept(again.token, user);
    assert.equal((await TeamMember.findByOrFail('user_id', user.id)).role, 'viewer');
  });
});
