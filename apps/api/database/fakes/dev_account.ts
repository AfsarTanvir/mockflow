import { faker } from '@faker-js/faker';
import { DateTime } from 'luxon';
import { randomBytes } from 'node:crypto';
import db from '@adonisjs/lucid/services/db';
import Company from '#models/company';
import CompanyInvite from '#models/company_invite';
import Profile from '#models/profile';
import ProfileMetadata from '#models/profile_metadata';
import type Project from '#models/project';
import ProjectInvite from '#models/project_invite';
import TeamMember from '#models/team_member';
import TeamMembership from '#models/team_membership';
import type User from '#models/user';
import * as EndpointService from '#services/endpoint_service';
import * as ProjectService from '#services/project_service';
import * as RuleService from '#services/rule_service';
import * as ScenarioService from '#services/scenario_service';
import * as TeamService from '#services/team_service';
import * as VersionService from '#services/version_service';

/**
 * Example content for the dev account (dev@mockflow.test), so that every page has something to
 * show after a reset: projects with scenarios, rules, versions and calls, people and teams in
 * Acme Inc, and invites both ways. Everything made here has a slug that starts with `seed-`.
 */

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface ScenarioSpec {
  name: string;
  description?: string;
  statusCode?: number;
  responseBody?: unknown;
  delayMs?: number;
  active?: boolean;
  rules?: { source: 'header' | 'query' | 'body'; field: string; value?: string }[];
}

interface EndpointSpec {
  method: Method;
  path: string;
  statusCode?: number;
  responseBody?: unknown;
  delayMs?: number;
  delayMaxMs?: number;
  isActive?: boolean;
  scenarios?: ScenarioSpec[];
}

const SHOP: EndpointSpec[] = [
  {
    method: 'GET',
    path: '/products',
    responseBody: {
      data: [
        { id: 1, name: 'Desk lamp', price: 39.5, inStock: true },
        { id: 2, name: 'Oak chair', price: 129, inStock: true },
        { id: 3, name: 'Wool rug', price: 210, inStock: false },
      ],
      total: 3,
    },
    scenarios: [
      {
        name: 'Nothing found',
        description: 'Add ?search=none to the address',
        responseBody: { data: [], total: 0 },
        rules: [{ source: 'query', field: 'search', value: 'none' }],
      },
      { name: 'Slow', description: 'Two seconds, for loading states', delayMs: 2000 },
    ],
  },
  {
    method: 'GET',
    path: '/products/:id',
    responseBody: {
      id: '{{param.id}}',
      name: '{{faker.commerce.productName}}',
      price: '{{faker.commerce.price}}',
      description: '{{faker.commerce.productDescription}}',
    },
    delayMs: 100,
    delayMaxMs: 400,
    scenarios: [
      {
        name: 'Not found',
        statusCode: 404,
        responseBody: { message: 'No such product' },
        rules: [{ source: 'header', field: 'x-test-case', value: 'missing' }],
      },
    ],
  },
  {
    method: 'POST',
    path: '/orders',
    statusCode: 201,
    responseBody: { id: '{{faker.string.uuid}}', status: 'pending' },
    scenarios: [
      {
        name: 'Card declined',
        statusCode: 402,
        responseBody: { message: 'The card was declined' },
        rules: [{ source: 'body', field: 'card.number', value: '4000000000000002' }],
      },
      {
        name: 'Payment service down',
        statusCode: 503,
        responseBody: { message: 'Payments are not available right now' },
        active: true,
      },
    ],
  },
  { method: 'DELETE', path: '/orders/:id', statusCode: 204 },
  {
    method: 'GET',
    path: '/v2/recommendations',
    responseBody: { data: [] },
    isActive: false,
  },
];

const WEATHER: EndpointSpec[] = [
  {
    method: 'GET',
    path: '/forecast/:city',
    responseBody: {
      city: '{{param.city}}',
      temperature: '{{faker.number.int({"min":-5,"max":35})}}',
      sky: 'partly cloudy',
    },
  },
  { method: 'GET', path: '/alerts', responseBody: { alerts: [] } },
];

const WEBSITE: EndpointSpec[] = [
  {
    method: 'GET',
    path: '/posts',
    responseBody: [
      { id: 1, title: 'We moved', author: 'Maya' },
      { id: 2, title: 'Spring menu', author: 'Leo' },
    ],
  },
  {
    method: 'POST',
    path: '/contact',
    statusCode: 202,
    responseBody: { message: 'Thanks, we will write back' },
  },
];

const MOBILE: EndpointSpec[] = [
  { method: 'GET', path: '/me', responseBody: { id: 1, name: 'Sam', plan: 'pro' } },
  {
    method: 'POST',
    path: '/login',
    responseBody: { token: 'example-token' },
    scenarios: [
      {
        name: 'Wrong password',
        statusCode: 401,
        responseBody: { message: 'Wrong email or password' },
        rules: [{ source: 'body', field: 'password', value: 'wrong' }],
      },
    ],
  },
];

/** Every example project logs its calls. */
const settings = { cors: true, log_requests: true, global_headers: {} };

async function setSlug(project: Project, slug: string) {
  project.slug = slug;
  await project.save();
}

async function addEndpoints(projectId: string, userId: string, specs: EndpointSpec[]) {
  for (const { scenarios = [], ...input } of specs) {
    const endpoint = await EndpointService.createEndpoint(projectId, userId, input);
    for (const { rules = [], active, ...scenario } of scenarios) {
      const { id } = await ScenarioService.createScenario(endpoint.id, userId, scenario);
      for (const { value, ...rule } of rules) {
        const operator = value === undefined ? 'exists' : 'equals';
        await RuleService.createRule(id, userId, { ...rule, operator, value });
      }
      if (active) await ScenarioService.activateScenario(id, userId);
    }
    await addLogs(projectId, endpoint);
  }
}

async function addLogs(
  projectId: string,
  endpoint: { id: string; method: string; path: string; statusCode: number; isActive: boolean }
) {
  if (!endpoint.isActive) return;
  const rows = Array.from({ length: faker.number.int({ min: 15, max: 40 }) }, () => ({
    project_id: projectId,
    endpoint_id: endpoint.id,
    method: endpoint.method,
    path: endpoint.path.replace(/:\w+/g, String(faker.number.int({ min: 1, max: 99 }))),
    status_code: faker.helpers.weightedArrayElement([
      { weight: 85, value: endpoint.statusCode },
      { weight: 10, value: 404 },
      { weight: 5, value: 500 },
    ]),
    duration: faker.number.int({ min: 2, max: 400 }),
    created_at: faker.date.recent({ days: 14 }),
  }));
  await db.table('request_logs').multiInsert(rows);
}

const openInvite = (email: string, role: 'admin' | 'member' | 'viewer', invitedBy: string) => ({
  email,
  role,
  invitedBy,
  token: randomBytes(32).toString('hex'),
  expiresAt: DateTime.now().plus({ days: 14 }),
});

/** Removes what an earlier run made. The fake users, and with them their profiles, go elsewhere. */
export async function clearDevAccount(dev: User) {
  await db.from('projects').where('owner_id', dev.id).where('slug', 'like', 'seed-%').delete();
  await db
    .from('teams')
    .where('slug', 'like', 'seed-%')
    .whereIn('company_id', db.from('companies').where('owner_user_id', dev.id).select('id'))
    .delete();
  await CompanyInvite.query()
    .where('invited_by', dev.id)
    .where('email', 'like', '%@seed.test')
    .delete();
  await CompanyInvite.query().where('email', dev.email).whereNull('accepted_at').delete();
}

/** `people`: fake users to work with. `other`: a fake company that invites the dev user. */
export async function seedDevAccount(
  dev: User,
  people: { id: string; name: string; email: string }[],
  other: { companyId: string; ownerUserId: string }
) {
  // --- Personal projects
  const shop = await ProjectService.createProject(dev.id, {
    name: 'Online shop',
    isPublic: true,
    basePath: '/api',
    settings,
  });
  await setSlug(shop, 'seed-online-shop');
  await addEndpoints(shop.id, dev.id, SHOP.slice(0, 3));
  await VersionService.createVersion(shop.id, dev.id, dev.name, 'Products and orders');
  await addEndpoints(shop.id, dev.id, SHOP.slice(3));
  await VersionService.createVersion(shop.id, dev.id, dev.name, 'Cancel an order');

  const weather = await ProjectService.createProject(dev.id, {
    name: 'Weather service',
    isPublic: false,
    settings,
  });
  await setSlug(weather, 'seed-weather-service');
  await addEndpoints(weather.id, dev.id, WEATHER);

  const [maya, leo, aiko, sam, noor, ivo] = people;
  await TeamMember.createMany(
    (
      [
        [maya, 'admin'],
        [leo, 'member'],
        [aiko, 'viewer'],
      ] as const
    ).map(([user, role]) => ({
      projectId: shop.id,
      userId: user.id,
      role,
      invitedAt: DateTime.now(),
    }))
  );
  await ProjectInvite.create({ projectId: shop.id, ...openInvite(noor.email, 'member', dev.id) });

  // --- People, teams and team projects in Acme Inc
  const acme = await Company.query()
    .where('owner_user_id', dev.id)
    .where('name', 'Acme Inc')
    .first();
  if (acme) {
    const own = await Profile.query().where({ user_id: dev.id, company_id: acme.id }).firstOrFail();
    const profiles = await Profile.createMany(
      (
        [
          [maya, 'admin'],
          [leo, 'member'],
          [aiko, 'member'],
          [sam, 'viewer'],
        ] as const
      ).map(([user, role]) => ({
        userId: user.id,
        companyId: acme.id,
        displayName: user.name,
        role,
        status: 'active' as const,
        visibility: 'company_member_only' as const,
        joinedAt: DateTime.now().minus({ days: 20 }),
      }))
    );
    const titles = ['Product manager', 'Frontend developer', 'Backend developer', 'Support'];
    await ProfileMetadata.createMany(
      profiles.map((p, i) => ({ profileId: p.id, jobTitle: titles[i], links: [], preferences: {} }))
    );
    await CompanyInvite.create({
      companyId: acme.id,
      ...openInvite(ivo.email, 'member', dev.id),
    });

    for (const { team: name, members, project, slug, endpoints } of [
      {
        team: 'Website',
        members: [profiles[0], profiles[1]],
        project: 'Company website',
        slug: 'seed-company-website',
        endpoints: WEBSITE,
      },
      {
        team: 'Mobile app',
        members: [profiles[1], profiles[2]],
        project: 'Mobile app API',
        slug: 'seed-mobile-app-api',
        endpoints: MOBILE,
      },
    ]) {
      const team = await TeamService.createTeam(acme.id, own.id, {
        name,
        visibility: 'company_member_only',
      });
      team.slug = `seed-${team.slug}`.slice(0, 80);
      await team.save();
      await TeamMembership.createMany(
        members.map((p) => ({
          teamId: team.id,
          profileId: p.id,
          role: 'member' as const,
          joinedAt: DateTime.now(),
        }))
      );
      const created = await ProjectService.createTeamProject(dev.id, team.id, {
        name: project,
        isPublic: false,
        settings,
      });
      await setSlug(created, slug);
      await addEndpoints(created.id, dev.id, endpoints);
    }
  }

  // --- Invites waiting for the dev user
  await CompanyInvite.create({
    companyId: other.companyId,
    ...openInvite(dev.email, 'member', other.ownerUserId),
  });
  const theirs = await db
    .from('projects')
    .where('owner_id', other.ownerUserId)
    .select('id')
    .first();
  if (theirs) {
    await ProjectInvite.create({
      projectId: theirs.id,
      ...openInvite(dev.email, 'viewer', other.ownerUserId),
    });
  }
}
