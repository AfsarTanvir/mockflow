import { isIP } from 'node:net';
import type { HttpContext } from '@adonisjs/core/http';
import { respondError } from '#app/exceptions/respond_error';
import * as AdminService from '#services/admin_service';
import {
  adminListValidator,
  adminProfileListValidator,
  adminEndpointListValidator,
  adminImpersonationListValidator,
  adminRequestLogListValidator,
  adminChangeRoleValidator,
} from '#validators/admin_validator';
import { updateCompanyValidator, transferOwnershipValidator } from '#validators/company_validator';
import { cursorPage, offsetPage, offsetParams, resolveKeyset } from '#queries/pagination';
import type User from '#models/user';
import type Company from '#models/company';
import type Profile from '#models/profile';
import type Team from '#models/team';
import type Project from '#models/project';
import type Endpoint from '#models/endpoint';
import type RequestLog from '#models/request_log';
import type ImpersonationLog from '#models/impersonation_log';

function listOpts(data: {
  page?: number;
  perPage?: number;
  search?: string;
  sort?: string;
  dir?: 'asc' | 'desc';
}) {
  return { ...offsetParams(data), search: data.search, sort: data.sort, dir: data.dir };
}

/* ---- output shapers (never leak internal columns) ---- */
const userView = (u: User) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  avatarUrl: u.avatarUrl,
  emailVerified: u.emailVerified,
  createdAt: u.createdAt,
});

const companyView = (c: Company) => ({
  id: c.id,
  name: c.name,
  slug: c.slug,
  visibility: c.visibility,
  createdAt: c.createdAt,
  owner: c.owner ? { id: c.owner.id, name: c.owner.name, email: c.owner.email } : null,
  totalMember: c.metadata?.totalMember ?? 0,
  totalTeam: c.metadata?.totalTeam ?? 0,
});

const profileView = (p: Profile) => ({
  id: p.id,
  displayName: p.displayName,
  role: p.role,
  status: p.status,
  visibility: p.visibility,
  createdAt: p.createdAt,
  user: p.user ? { id: p.user.id, name: p.user.name, email: p.user.email } : null,
  company: p.company ? { id: p.company.id, name: p.company.name, slug: p.company.slug } : null,
});

const teamView = (t: Team) => ({
  id: t.id,
  name: t.name,
  slug: t.slug,
  visibility: t.visibility,
  createdAt: t.createdAt,
  company: t.company ? { id: t.company.id, name: t.company.name, slug: t.company.slug } : null,
  totalMember: t.metadata?.totalMember ?? 0,
});

const projectView = (pr: Project) => ({
  id: pr.id,
  name: pr.name,
  slug: pr.slug,
  isPublic: pr.isPublic,
  createdAt: pr.createdAt,
  owner: pr.owner ? { id: pr.owner.id, name: pr.owner.name, email: pr.owner.email } : null,
});

const endpointView = (e: Endpoint) => ({
  id: e.id,
  method: e.method,
  path: e.path,
  statusCode: e.statusCode,
  isActive: e.isActive,
  createdAt: e.createdAt,
  project: e.project ? { id: e.project.id, name: e.project.name, slug: e.project.slug } : null,
});

const requestLogView = (l: RequestLog) => ({
  id: l.id,
  method: l.method,
  path: l.path,
  statusCode: l.statusCode,
  duration: l.duration,
  createdAt: l.createdAt,
  projectId: l.projectId,
  endpointId: l.endpointId,
  project: l.project ? { id: l.project.id, name: l.project.name, slug: l.project.slug } : null,
});

/** The address is the one at that time; the name is null once the account is gone. */
const impersonationView = (l: ImpersonationLog) => ({
  id: l.id,
  admin: { id: l.adminId, name: l.admin?.name ?? null, email: l.adminEmail },
  target: { id: l.targetId, name: l.target?.name ?? null, email: l.targetEmail },
  ip: l.ip,
  createdAt: l.createdAt,
});

export default class AdminController {
  /** GET /api/admin/stats */
  async stats({ response }: HttpContext) {
    return response.ok(await AdminService.getStats());
  }

  /** GET /api/admin/users */
  async users({ request, response }: HttpContext) {
    const data = await request.validateUsing(adminListValidator);
    const result = await AdminService.listUsers(listOpts(data));
    return response.ok(offsetPage(result, userView));
  }

  /** GET /api/admin/companies */
  async companies({ request, response }: HttpContext) {
    const data = await request.validateUsing(adminListValidator);
    const result = await AdminService.listCompanies(listOpts(data));
    return response.ok(offsetPage(result, companyView));
  }

  /** GET /api/admin/profiles */
  async profiles({ request, response }: HttpContext) {
    const data = await request.validateUsing(adminProfileListValidator);
    const result = await AdminService.listProfiles({
      ...listOpts(data),
      companyId: data.companyId,
      status: data.status,
      role: data.role,
    });
    return response.ok(offsetPage(result, profileView));
  }

  /** GET /api/admin/teams */
  async teams({ request, response }: HttpContext) {
    const data = await request.validateUsing(adminListValidator);
    const result = await AdminService.listTeams(listOpts(data));
    return response.ok(offsetPage(result, teamView));
  }

  /** GET /api/admin/projects */
  async projects({ request, response }: HttpContext) {
    const data = await request.validateUsing(adminListValidator);
    const result = await AdminService.listProjects(listOpts(data));
    return response.ok(offsetPage(result, projectView));
  }

  /** GET /api/admin/endpoints */
  async endpoints({ request, response }: HttpContext) {
    const data = await request.validateUsing(adminEndpointListValidator);
    const result = await AdminService.listEndpoints({
      ...listOpts(data),
      projectId: data.projectId,
      method: data.method,
    });
    return response.ok(offsetPage(result, endpointView));
  }

  /**
   * GET /api/admin/request-logs?limit=&cursor= — the log firehose, newest first.
   * Keyset-paginated (not offset) because the table is unbounded and its head
   * moves while the console is open; see `AdminQueries.listRequestLogs`.
   */
  async requestLogs({ request, response }: HttpContext) {
    const data = await request.validateUsing(adminRequestLogListValidator);
    try {
      const keyset = resolveKeyset(data);
      const rows = await AdminService.listRequestLogs(
        { projectId: data.projectId, method: data.method, statusCode: data.statusCode },
        keyset
      );
      return response.ok(cursorPage(rows, keyset, requestLogView));
    } catch (error) {
      return respondError(error, response);
    }
  }

  /* ---- company management ---- */
  async updateCompany({ params, request, response }: HttpContext) {
    const data = await request.validateUsing(updateCompanyValidator);
    try {
      const company = await AdminService.updateCompany(params.id, data);
      return response.ok(companyView(company));
    } catch (error) {
      return respondError(error, response);
    }
  }

  async deleteCompany({ params, response }: HttpContext) {
    try {
      await AdminService.deleteCompany(params.id);
      return response.ok({ message: 'Company deleted' });
    } catch (error) {
      return respondError(error, response);
    }
  }

  async transferOwnership({ params, request, response }: HttpContext) {
    const { newOwnerProfileId } = await request.validateUsing(transferOwnershipValidator);
    try {
      await AdminService.transferOwnership(params.id, newOwnerProfileId);
      return response.ok({ message: 'Ownership transferred' });
    } catch (error) {
      return respondError(error, response);
    }
  }

  /* ---- profile management ---- */
  async suspendProfile({ params, response }: HttpContext) {
    try {
      const p = await AdminService.suspendProfile(params.id);
      return response.ok({ id: p.id, status: p.status });
    } catch (error) {
      return respondError(error, response);
    }
  }

  async reactivateProfile({ params, response }: HttpContext) {
    try {
      const p = await AdminService.reactivateProfile(params.id);
      return response.ok({ id: p.id, status: p.status });
    } catch (error) {
      return respondError(error, response);
    }
  }

  async deleteProfile({ params, response }: HttpContext) {
    try {
      const p = await AdminService.deactivateProfile(params.id);
      return response.ok({ id: p.id, status: p.status });
    } catch (error) {
      return respondError(error, response);
    }
  }

  async changeProfileRole({ params, request, response }: HttpContext) {
    const { role } = await request.validateUsing(adminChangeRoleValidator);
    try {
      const p = await AdminService.changeProfileRole(params.id, role);
      return response.ok(profileView(p));
    } catch (error) {
      return respondError(error, response);
    }
  }

  /* ---- impersonation ---- */
  /** GET /api/admin/impersonations */
  async impersonations({ request, response }: HttpContext) {
    const data = await request.validateUsing(adminImpersonationListValidator);
    const result = await AdminService.listImpersonations({
      ...offsetParams(data),
      search: data.search,
    });
    return response.ok(offsetPage(result, impersonationView));
  }

  async impersonate({ auth, params, request, response }: HttpContext) {
    // The dashboard's server makes this call and says for whom. Anyone could claim that address, so
    // the one the call really came from is kept next to it.
    const visitor = request.header('x-visitor-ip') ?? '';
    const ip = request.ip();
    const from = isIP(visitor) && visitor !== ip ? `${visitor} via ${ip}`.slice(0, 64) : ip;
    try {
      const { token, target } = await AdminService.impersonate(params.userId, auth.user!, from);
      return response.ok({
        token: token.value!.release(),
        user: userView(target),
        expiresAt: token.expiresAt,
      });
    } catch (error) {
      return respondError(error, response);
    }
  }
}
