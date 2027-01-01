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
  const today = DateTime.now().setZone(zone).startOf('day');
  // startOf again: a clock change can make a day start at 01:00.
  const days = Array.from({ length: DAYS }, (_, i) =>
    today.minus({ days: DAYS - 1 - i }).startOf('day')
  );

  // serialize() is untyped; these are the Project columns used below.
  type Row = { id: string; name: string; userRole: string };
  const projects = (await ProjectService.listForUser(userId)) as Row[];
  const ids = projects.map((p) => p.id);
  const names = new Map(projects.map((p) => [p.id, p.name]));

  // `where in ()` with no ids is valid (it matches nothing), so a new account needs no special case.
  const [endpoints, traffic, latest] = await Promise.all([
    EndpointQueries.countByProject(ids),
    RequestLogQueries.trafficByDay(
      ids,
      days.map((d) => d.toJSDate())
    ),
    RequestLogQueries.latestForProjects(ids, LATEST),
  ]);
  const byDay = new Map(traffic.map((t) => [t.day, t]));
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
    traffic: days.map((day, i) => ({
      date: day.toISODate()!,
      requests: byDay.get(i)?.requests ?? 0,
      errors: byDay.get(i)?.errors ?? 0,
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
