/**
 * Everything the assistant can do: each tool is ONE call to MockFlow's own API. There is
 * no generic "call this URL" tool, so this file is the whole boundary.
 *
 * `access` decides who has to agree:
 *   read        - runs at once
 *   write       - asks, unless the chat has auto-approve on
 *   destructive - always asks (deletes, overwrites, and changes to who has access)
 *
 * Left out on purpose: sign-in and passwords, uploads, the admin console, deleting or
 * leaving a company, ownership transfer, and the AI settings themselves.
 *
 * Descriptions are paid for on every message: keep them short, and keep the order
 * stable (providers cache the list as a prefix).
 */

type JsonSchema = Record<string, unknown>;
export type ToolAccess = 'read' | 'write' | 'destructive';

export interface ToolDefinition {
  name: string;
  description: string;
  access: ToolAccess;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** `:params` are UUIDs taken from the input. Other input goes to the query or body. */
  path: string;
  inputSchema: JsonSchema;
  /** Keep only these fields of each item in a list response (saves tokens, hides secrets). */
  pick?: readonly string[];
  /** The list can be long: take a `search` text and match it against these fields. */
  searchIn?: readonly string[];
  /** Shown to the user before they approve it. */
  warning?: string;
  /** Where to look up what the call is about, shown to the user when they approve it. */
  target?: { path: string; label: (data: any, input: any) => string | undefined };
}

const id = (description: string) => ({ type: 'string', description: `${description} (UUID)` });
const str = (description?: string) => ({ type: 'string', ...(description && { description }) });
const int = (description?: string) => ({ type: 'integer', ...(description && { description }) });
const bool = (description?: string) => ({ type: 'boolean', ...(description && { description }) });
const oneOf = (...values: string[]) => ({ type: 'string', enum: values });
const headers = (description: string) => ({
  type: 'object',
  description,
  additionalProperties: { type: 'string' },
});
const object = (properties: JsonSchema, required: string[] = []): JsonSchema => ({
  type: 'object',
  properties,
  required,
});

/** Changing one of these changes who can see something, so the call always asks. */
const ACCESS_FIELDS = ['isPublic', 'visibility'];

/** What this call does, which can depend on its input. */
export function accessOf(tool: ToolDefinition, input: Record<string, unknown>): ToolAccess {
  const changesAccess = ACCESS_FIELDS.some((field) => input[field] !== undefined);
  return tool.access === 'write' && changesAccess ? 'destructive' : tool.access;
}

const search = str('Only rows with this text in the method, path or project name');
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
// No `type`: a body can be an object, a list, a string, a number or null.
const body = { description: 'Any JSON. Strings may hold {{faker.*}} and {{param.*}} templates' };

const endpointFields = {
  statusCode: int('100-599, default 200'),
  responseBody: body,
  responseHeaders: headers('Response headers'),
  delayMs: int('0-5000'),
  delayMaxMs: int('0-5000. Set for a random delay between delayMs and this'),
  isActive: bool(),
};
const scenarioFields = {
  description: str(),
  statusCode: int(),
  responseBody: body,
  responseHeaders: headers('Replaces the endpoint headers'),
  delayMs: int(),
  delayMaxMs: int(),
  priority: int('Lower is checked first. Default 0'),
};
const settings = object(
  {
    cors: bool(),
    log_requests: bool(),
    global_headers: headers('Added to every mock response'),
  },
  ['cors', 'log_requests']
);
const projectFields = {
  basePath: str('Prefix for every endpoint path, e.g. /v1'),
  isPublic: bool('false = only people with access can call the mocks'),
};
const teamFields = {
  description: str(),
  visibility: oneOf('private', 'company_member_only', 'public'),
};
const page = { limit: int('1-100'), cursor: str('nextCursor of the previous page') };

const PROJECT = ['id', 'name', 'slug', 'basePath', 'isPublic', 'teamId', 'userRole'] as const;
const ENDPOINT = ['id', 'method', 'path', 'statusCode', 'isActive', 'delayMs', 'delayMaxMs'];

const byId = (list: any, wanted: string, label: (item: any) => string | undefined) => {
  const item = Array.isArray(list) ? list.find((x) => x?.id === wanted) : undefined;
  return item && label(item);
};
const project = { path: '/api/projects/:projectId', label: (p: any) => p.name };
const endpoint = {
  path: '/api/endpoints/:endpointId',
  label: (e: any) => `${e.method} ${e.path}`,
};
const scenario = { path: '/api/scenarios/:scenarioId', label: (s: any) => s.name };
const team = { path: '/api/teams/:teamId', label: (t: any) => t.name };
const profile = { path: '/api/profiles/:profileId', label: (p: any) => p.displayName };
const rule = {
  path: '/api/scenarios/:scenarioId/rules',
  label: (rules: any, input: any) =>
    byId(rules, input.ruleId, (r) => [r.source, r.field, r.operator, r.value].join(' ').trim()),
};
const projectMember = {
  path: '/api/projects/:projectId/team',
  label: (t: any, input: any) =>
    byId(t.members, input.memberId, (m) => `${m.user.name} (${m.user.email})`),
};
const schedule = {
  path: '/api/projects/:projectId/scheduled-calls',
  label: (list: any, input: any) =>
    byId(list, input.scheduledCallId, (c) => `${c.method} ${c.path}`),
};

const projectId = id('Project');
const endpointId = id('Endpoint');
const scenarioId = id('Scenario');
const scheduledCallId = id('Scheduled call');
const companyId = id('Company');
const teamId = id('Team');
const profileId = id('Company profile, not the user id');

export const TOOLS: readonly ToolDefinition[] = [
  /* ---- projects ---- */
  {
    name: 'list_projects',
    description: "The user's personal projects. Team projects: list_team_projects.",
    access: 'read',
    method: 'GET',
    path: '/api/projects',
    inputSchema: object({}),
    pick: PROJECT,
  },
  {
    name: 'get_project',
    description: 'One project with its settings and the user’s role.',
    access: 'read',
    method: 'GET',
    path: '/api/projects/:projectId',
    inputSchema: object({ projectId }, ['projectId']),
  },
  {
    name: 'create_project',
    description: 'Create a personal project.',
    access: 'write',
    method: 'POST',
    path: '/api/projects',
    inputSchema: object({ name: str(), ...projectFields, settings }, ['name']),
  },
  {
    name: 'update_project',
    description:
      'Change a project. `settings` replaces all settings: read get_project first and send every field back.',
    access: 'write',
    method: 'PUT',
    path: '/api/projects/:projectId',
    inputSchema: object({ projectId, name: str(), ...projectFields, settings }, ['projectId']),
    target: project,
  },
  {
    name: 'delete_project',
    description: 'Delete a project with all its endpoints, history and logs. Cannot be undone.',
    warning: 'Its endpoints, history and logs are deleted too. This cannot be undone.',
    access: 'destructive',
    method: 'DELETE',
    path: '/api/projects/:projectId',
    inputSchema: object({ projectId }, ['projectId']),
    target: project,
  },

  /* ---- endpoints ---- */
  {
    name: 'list_my_endpoints',
    description: 'Endpoints of all personal projects, without bodies. Use it to search.',
    access: 'read',
    method: 'GET',
    path: '/api/endpoints',
    inputSchema: object({ search }),
    pick: [...ENDPOINT, 'project'],
    searchIn: ['method', 'path', 'project'],
  },
  {
    name: 'list_endpoints',
    description: 'Endpoints of one project, without bodies.',
    access: 'read',
    method: 'GET',
    path: '/api/projects/:projectId/endpoints',
    inputSchema: object({ projectId, search }, ['projectId']),
    pick: ENDPOINT,
    searchIn: ['method', 'path'],
  },
  {
    name: 'get_endpoint',
    description: 'One endpoint with its response body and headers.',
    access: 'read',
    method: 'GET',
    path: '/api/endpoints/:endpointId',
    inputSchema: object({ endpointId }, ['endpointId']),
  },
  {
    name: 'create_endpoint',
    description: 'Create one mock endpoint. For several, use create_endpoints.',
    access: 'write',
    method: 'POST',
    path: '/api/projects/:projectId/endpoints',
    inputSchema: object(
      { projectId, method: oneOf(...METHODS), path: str('e.g. /users/:id'), ...endpointFields },
      ['projectId', 'method', 'path']
    ),
    target: project,
  },
  {
    name: 'create_endpoints',
    description:
      'Create several endpoints in one go (project admin). Existing ones with the same method and path are skipped.',
    access: 'write',
    method: 'POST',
    path: '/api/projects/:projectId/import/openapi/apply',
    inputSchema: object(
      {
        projectId,
        endpoints: {
          type: 'array',
          items: object(
            {
              method: oneOf(...METHODS),
              path: str(),
              statusCode: int(),
              responseBody: body,
              responseHeaders: headers('Response headers'),
              delayMs: int(),
            },
            ['method', 'path', 'statusCode']
          ),
        },
      },
      ['projectId', 'endpoints']
    ),
    target: project,
  },
  {
    name: 'update_endpoint',
    description: 'Change an endpoint. Send only the fields to change.',
    access: 'write',
    method: 'PUT',
    path: '/api/endpoints/:endpointId',
    inputSchema: object({ endpointId, method: oneOf(...METHODS), path: str(), ...endpointFields }, [
      'endpointId',
    ]),
    target: endpoint,
  },
  {
    name: 'delete_endpoint',
    description: 'Delete an endpoint with its scenarios and schedules.',
    access: 'destructive',
    method: 'DELETE',
    path: '/api/endpoints/:endpointId',
    inputSchema: object({ endpointId }, ['endpointId']),
    target: endpoint,
  },

  /* ---- scenarios and rules ---- */
  {
    name: 'list_scenarios',
    description: 'Scenarios (alternative responses) of an endpoint.',
    access: 'read',
    method: 'GET',
    path: '/api/endpoints/:endpointId/scenarios',
    inputSchema: object({ endpointId }, ['endpointId']),
  },
  {
    name: 'create_scenario',
    description: 'Add a scenario. Set at least one of status, body, headers or delay.',
    access: 'write',
    method: 'POST',
    path: '/api/endpoints/:endpointId/scenarios',
    inputSchema: object({ endpointId, name: str(), ...scenarioFields }, ['endpointId', 'name']),
    target: endpoint,
  },
  {
    name: 'update_scenario',
    description: 'Change a scenario. null makes a field inherit from the endpoint again.',
    access: 'write',
    method: 'PUT',
    path: '/api/scenarios/:scenarioId',
    inputSchema: object({ scenarioId, name: str(), ...scenarioFields }, ['scenarioId']),
    target: scenario,
  },
  {
    name: 'activate_scenario',
    description: 'Make a scenario the active response. It switches the others off.',
    access: 'write',
    method: 'POST',
    path: '/api/scenarios/:scenarioId/activate',
    inputSchema: object({ scenarioId }, ['scenarioId']),
    target: scenario,
  },
  {
    name: 'deactivate_scenarios',
    description: 'Go back to the endpoint’s default response.',
    access: 'write',
    method: 'POST',
    path: '/api/endpoints/:endpointId/scenarios/deactivate-all',
    inputSchema: object({ endpointId }, ['endpointId']),
    target: endpoint,
  },
  {
    name: 'delete_scenario',
    description: 'Delete a scenario and its rules.',
    access: 'destructive',
    method: 'DELETE',
    path: '/api/scenarios/:scenarioId',
    inputSchema: object({ scenarioId }, ['scenarioId']),
    target: scenario,
  },
  {
    name: 'list_rules',
    description: 'Rules that switch a scenario on for matching requests.',
    access: 'read',
    method: 'GET',
    path: '/api/scenarios/:scenarioId/rules',
    inputSchema: object({ scenarioId }, ['scenarioId']),
  },
  {
    name: 'create_rule',
    description: 'Add a rule. All rules of a scenario must match.',
    access: 'write',
    method: 'POST',
    path: '/api/scenarios/:scenarioId/rules',
    inputSchema: object(
      {
        scenarioId,
        source: oneOf('header', 'query', 'body'),
        field: str('Header or query name, or a dot path in the body'),
        operator: oneOf('equals', 'exists'),
        value: str('Only for equals'),
      },
      ['scenarioId', 'source', 'field', 'operator']
    ),
    target: scenario,
  },
  {
    name: 'delete_rule',
    description: 'Delete a rule.',
    access: 'destructive',
    method: 'DELETE',
    path: '/api/rules/:ruleId',
    inputSchema: object({ scenarioId, ruleId: id('Rule') }, ['scenarioId', 'ruleId']),
    target: rule,
  },

  /* ---- calling mocks, logs ---- */
  {
    name: 'call_mock',
    description:
      'Send a request to a mock URL (/mock/<slug><path>) and see the real response. Changes nothing except the request log.',
    access: 'read',
    method: 'GET',
    path: '/mock',
    inputSchema: object(
      {
        slug: str('Project slug'),
        method: oneOf(...METHODS),
        path: str('Base path + endpoint path with params filled in, e.g. /v1/users/42?x=1'),
        requestHeaders: headers('Request headers'),
        requestBody: { description: 'JSON request body, not for GET' },
      },
      ['slug', 'method', 'path']
    ),
  },
  {
    name: 'list_request_logs',
    description: 'Latest calls to a project’s mocks, newest first.',
    access: 'read',
    method: 'GET',
    path: '/api/projects/:projectId/request-logs',
    inputSchema: object({ projectId, ...page }, ['projectId']),
  },

  /* ---- versions, export ---- */
  {
    name: 'list_versions',
    description: 'Saved snapshots of a project.',
    access: 'read',
    method: 'GET',
    path: '/api/projects/:projectId/versions',
    inputSchema: object({ projectId, ...page }, ['projectId']),
  },
  {
    name: 'save_version',
    description: 'Save a snapshot of a project.',
    access: 'write',
    method: 'POST',
    path: '/api/projects/:projectId/versions',
    inputSchema: object({ projectId, message: str('What changed') }, ['projectId']),
    target: project,
  },
  {
    name: 'restore_version',
    description:
      'Replace the project’s endpoints with a snapshot. The current state is saved as a version first.',
    access: 'destructive',
    method: 'POST',
    path: '/api/projects/:projectId/versions/:versionId/restore',
    inputSchema: object({ projectId, versionId: id('Version') }, ['projectId', 'versionId']),
    target: project,
  },
  {
    name: 'export_openapi',
    description: 'The project as an OpenAPI document. Large projects are cut off.',
    access: 'read',
    method: 'GET',
    path: '/api/projects/:projectId/export/openapi',
    inputSchema: object({ projectId }, ['projectId']),
  },

  /* ---- scheduled calls ---- */
  {
    name: 'scheduler_status',
    description: 'Whether scheduled calls can be used right now.',
    access: 'read',
    method: 'GET',
    path: '/api/scheduler/status',
    inputSchema: object({}),
  },
  {
    name: 'list_scheduled_calls',
    description: 'Scheduled mock calls of a project.',
    access: 'read',
    method: 'GET',
    path: '/api/projects/:projectId/scheduled-calls',
    inputSchema: object({ projectId }, ['projectId']),
  },
  {
    name: 'create_scheduled_call',
    description: 'Call a mock once (runAt) or repeatedly (intervalSeconds).',
    access: 'write',
    method: 'POST',
    path: '/api/projects/:projectId/scheduled-calls',
    inputSchema: object(
      {
        projectId,
        endpointId,
        path: str('Concrete path with params filled in'),
        mode: oneOf('once', 'repeat'),
        runAt: str('ISO 8601 with time zone, for once'),
        intervalSeconds: int('At least 60, for repeat'),
        requestHeaders: headers('Request headers'),
        requestBody: str(),
      },
      ['projectId', 'endpointId', 'path', 'mode']
    ),
    target: endpoint,
  },
  ...(['pause', 'resume', 'run'] as const).map((action): ToolDefinition => ({
    name: `${action}_scheduled_call`,
    description: {
      pause: 'Pause a scheduled call.',
      resume: 'Resume a paused scheduled call.',
      run: 'Run a scheduled call now.',
    }[action],
    access: 'write',
    method: 'POST',
    path: `/api/scheduled-calls/:scheduledCallId/${action}`,
    inputSchema: object({ projectId, scheduledCallId }, ['projectId', 'scheduledCallId']),
    target: schedule,
  })),
  {
    name: 'delete_scheduled_call',
    description: 'Delete a scheduled call.',
    access: 'destructive',
    method: 'DELETE',
    path: '/api/scheduled-calls/:scheduledCallId',
    inputSchema: object({ projectId, scheduledCallId }, ['projectId', 'scheduledCallId']),
    target: schedule,
  },

  /* ---- sharing a personal project ---- */
  {
    name: 'list_project_members',
    description: 'Who has access to a project, and pending invites.',
    access: 'read',
    method: 'GET',
    path: '/api/projects/:projectId/team',
    inputSchema: object({ projectId }, ['projectId']),
  },
  {
    name: 'invite_to_project',
    description: 'Invite someone to a personal project by email.',
    access: 'destructive',
    method: 'POST',
    path: '/api/projects/:projectId/team/invite',
    inputSchema: object({ projectId, email: str(), role: oneOf('admin', 'member', 'viewer') }, [
      'projectId',
      'email',
      'role',
    ]),
    target: project,
  },
  {
    name: 'change_project_role',
    description: 'Change a project member’s role.',
    access: 'destructive',
    method: 'PUT',
    path: '/api/projects/:projectId/team/:memberId/role',
    inputSchema: object(
      { projectId, memberId: id('Member'), role: oneOf('admin', 'member', 'viewer') },
      ['projectId', 'memberId', 'role']
    ),
    target: projectMember,
  },
  {
    name: 'remove_project_member',
    description: 'Remove someone from a project.',
    access: 'destructive',
    method: 'DELETE',
    path: '/api/projects/:projectId/team/:memberId',
    inputSchema: object({ projectId, memberId: id('Member') }, ['projectId', 'memberId']),
    target: projectMember,
  },

  /* ---- companies and teams ---- */
  {
    name: 'list_companies',
    description: 'The user’s companies, with their role and profile in each.',
    access: 'read',
    method: 'GET',
    path: '/api/companies',
    inputSchema: object({}),
  },
  {
    name: 'list_company_members',
    description: 'Members of a company (their profiles).',
    access: 'read',
    method: 'GET',
    path: '/api/companies/:companyId/profiles',
    inputSchema: object({ companyId }, ['companyId']),
    pick: ['id', 'displayName', 'role', 'status', 'jobTitle', 'department'],
  },
  {
    name: 'list_company_invites',
    description: 'Invites to a company that are still open (company admin).',
    access: 'read',
    method: 'GET',
    path: '/api/companies/:companyId/invites',
    inputSchema: object({ companyId }, ['companyId']),
    pick: ['id', 'email', 'role', 'createdAt', 'expiresAt'],
  },
  {
    name: 'invite_company_member',
    description:
      'Invite someone to a company by email (company admin). They join when they accept the invite.',
    access: 'destructive',
    method: 'POST',
    path: '/api/companies/:companyId/invites',
    inputSchema: object({ companyId, email: str(), role: oneOf('admin', 'member', 'viewer') }, [
      'companyId',
      'email',
    ]),
    pick: ['id', 'email', 'role', 'expiresAt'],
  },
  {
    name: 'change_company_role',
    description: 'Change a member’s company role (company admin).',
    access: 'destructive',
    method: 'PATCH',
    path: '/api/profiles/:profileId/role',
    inputSchema: object({ profileId, role: oneOf('admin', 'member', 'viewer') }, [
      'profileId',
      'role',
    ]),
    target: profile,
  },
  ...(['suspend', 'reactivate'] as const).map((action): ToolDefinition => ({
    name: `${action}_company_member`,
    description: `${action === 'suspend' ? 'Suspend' : 'Reactivate'} a company member (company admin).`,
    access: 'destructive',
    method: 'POST',
    path: `/api/profiles/:profileId/${action}`,
    inputSchema: object({ profileId }, ['profileId']),
    target: profile,
  })),
  {
    name: 'list_teams',
    description: 'Teams of a company.',
    access: 'read',
    method: 'GET',
    path: '/api/companies/:companyId/teams',
    inputSchema: object({ companyId }, ['companyId']),
    pick: ['id', 'name', 'slug', 'description', 'visibility', 'totalMember', 'totalProject'],
  },
  {
    name: 'create_team',
    description: 'Create a team in a company.',
    access: 'write',
    method: 'POST',
    path: '/api/companies/:companyId/teams',
    inputSchema: object({ companyId, name: str(), ...teamFields }, ['companyId', 'name']),
  },
  {
    name: 'update_team',
    description: 'Change a team’s name, description or visibility.',
    access: 'write',
    method: 'PUT',
    path: '/api/teams/:teamId',
    inputSchema: object({ teamId, name: str(), ...teamFields }, ['teamId']),
    target: team,
  },
  {
    name: 'delete_team',
    description:
      'Delete a team with all its projects and their endpoints, history and logs. Cannot be undone.',
    warning: 'All projects of this team are deleted too. This cannot be undone.',
    access: 'destructive',
    method: 'DELETE',
    path: '/api/teams/:teamId',
    inputSchema: object({ teamId }, ['teamId']),
    target: team,
  },
  {
    name: 'list_team_members',
    description: 'Members of a team.',
    access: 'read',
    method: 'GET',
    path: '/api/teams/:teamId/members',
    inputSchema: object({ teamId }, ['teamId']),
  },
  {
    name: 'add_team_member',
    description: 'Add a company member to a team.',
    access: 'destructive',
    method: 'POST',
    path: '/api/teams/:teamId/members',
    inputSchema: object({ teamId, profileId, role: oneOf('admin', 'member') }, [
      'teamId',
      'profileId',
    ]),
    target: profile,
  },
  {
    name: 'change_team_role',
    description: 'Change a member’s role in a team.',
    access: 'destructive',
    method: 'PATCH',
    path: '/api/teams/:teamId/members/:profileId',
    inputSchema: object({ teamId, profileId, role: oneOf('admin', 'member') }, [
      'teamId',
      'profileId',
      'role',
    ]),
    target: profile,
  },
  {
    name: 'remove_team_member',
    description: 'Remove someone from a team.',
    access: 'destructive',
    method: 'DELETE',
    path: '/api/teams/:teamId/members/:profileId',
    inputSchema: object({ teamId, profileId }, ['teamId', 'profileId']),
    target: profile,
  },
  {
    name: 'list_team_projects',
    description: 'Projects owned by a team.',
    access: 'read',
    method: 'GET',
    path: '/api/teams/:teamId/projects',
    inputSchema: object({ teamId }, ['teamId']),
    pick: PROJECT,
  },
  {
    name: 'create_team_project',
    description: 'Create a project owned by a team (team or company admin).',
    access: 'write',
    method: 'POST',
    path: '/api/teams/:teamId/projects',
    inputSchema: object({ teamId, name: str(), ...projectFields }, ['teamId', 'name']),
    target: team,
  },
];

const BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

export function findTool(name: string): ToolDefinition | undefined {
  return BY_NAME.get(name);
}
