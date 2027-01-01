import { DateTime, IANAZone } from 'luxon';
import * as ProjectService from '#services/project_service';
import * as EndpointQueries from '#queries/endpoint_queries';
import * as RequestLogQueries from '#queries/request_log_queries';

/** Days in the traffic chart, today included. */
const DAYS = 14;
const LATEST = 8;

/**
 * What the dashboard's first page shows: totals, mock traffic per day (in the
 * viewer's time zone) and the latest requests, over the user's own projects.
 * An unknown time zone falls back to UTC.
 */
export async function forUser(userId: string, tz?: string) {
  const zone = tz && IANAZone.isValidZone(tz) ? tz : 'UTC';
  const since = DateTime.now()
    .setZone(zone)
    .startOf('day')
    .minus({ days: DAYS - 1 });
  const dates = Array.from({ length: DAYS }, (_, i) => since.plus({ days: i }).toISODate()!);

  // serialize() is untyped; these are the Project columns used below.
  type Row = { id: string; name: string; userRole: string };
  const projects = (await ProjectService.listForUser(userId)) as Row[];
  const ids = projects.map((p) => p.id);
  const names = new Map(projects.map((p) => [p.id, p.name]));

  // `where in ()` with no ids is valid (it matches nothing), so a new account needs no special case.
  const [endpoints, traffic, latest] = await Promise.all([
    EndpointQueries.countByProject(ids),
    RequestLogQueries.trafficByDay(ids, since.toJSDate(), zone),
    RequestLogQueries.latestForProjects(ids, LATEST),
  ]);
  const byDate = new Map(traffic.map((t) => [t.date, t]));
  const sum = (pick: (t: (typeof traffic)[number]) => number) =>
    traffic.reduce((total, t) => total + pick(t), 0);
  const requests = sum((t) => t.requests);

  return {
    totals: {
      projects: projects.length,
      endpoints: endpoints.reduce((n, e) => n + e.total, 0),
      activeEndpoints: endpoints.reduce((n, e) => n + e.active, 0),
      requests,
      errors: sum((t) => t.errors),
      averageMs: requests ? Math.round(sum((t) => t.durationSum) / requests) : null,
    },
    /** One entry per day, oldest first, quiet days included. */
    traffic: dates.map((date) => ({
      date,
      requests: byDate.get(date)?.requests ?? 0,
      errors: byDate.get(date)?.errors ?? 0,
    })),
    endpointsByProject: Object.fromEntries(endpoints.map((e) => [e.projectId, e.total])),
    latest: latest.map((l) => ({
      id: l.id,
      method: l.method,
      path: l.path,
      statusCode: l.statusCode,
      duration: l.duration,
      createdAt: l.createdAt,
      project: { id: l.projectId, name: names.get(l.projectId)! },
    })),
  };
}
