import { test } from '@japa/runner';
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
});
