import type { HttpContext } from '@adonisjs/core/http';
import { respondError } from '#app/exceptions/respond_error';
import * as ProfileQueries from '#queries/profile_queries';
import * as CompanyInviteService from '#services/company_invite_service';
import { companyInviteValidator } from '#validators/profile_validator';

export default class CompanyInvitesController {
  /** GET /api/companies/:companyId/invites — open invites, company admin+. */
  async index({ auth, params, response }: HttpContext) {
    const actor = await ProfileQueries.findActiveByUserAndCompany(auth.user!.id, params.companyId);
    if (!actor) return response.forbidden({ message: 'Access denied' });
    try {
      return response.ok(await CompanyInviteService.list(params.companyId, actor));
    } catch (error) {
      return respondError(error, response);
    }
  }

  /** POST /api/companies/:companyId/invites — invite someone by email, company admin+. */
  async store({ auth, params, request, response }: HttpContext) {
    const actor = await ProfileQueries.findActiveByUserAndCompany(auth.user!.id, params.companyId);
    if (!actor) return response.forbidden({ message: 'Access denied' });

    const data = await request.validateUsing(companyInviteValidator);
    try {
      const invite = await CompanyInviteService.invite(
        params.companyId,
        actor,
        auth.user!.name,
        data
      );
      return response.created(invite);
    } catch (error) {
      return respondError(error, response);
    }
  }

  /** DELETE /api/companies/:companyId/invites/:inviteId — withdraw an open invite. */
  async destroy({ auth, params, response }: HttpContext) {
    const actor = await ProfileQueries.findActiveByUserAndCompany(auth.user!.id, params.companyId);
    if (!actor) return response.forbidden({ message: 'Access denied' });
    try {
      await CompanyInviteService.revoke(params.companyId, actor, params.inviteId);
      return response.ok({ message: 'Invite revoked' });
    } catch (error) {
      return respondError(error, response);
    }
  }
}
