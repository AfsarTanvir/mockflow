'use client';

import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  FolderOpen,
  Plus,
  Radio,
  Sparkles,
  Timer,
  TriangleAlert,
  Zap,
} from 'lucide-react';
import { useUser } from '@/query/auth';
import { useOverview } from '@/query/overview';
import { useProjects } from '@/query/projects';
import { Page, PageHeader, Section } from '@/components/layout/page';
import { StatCard } from '@/components/layout/stat-card';
import { ProjectCard } from '@/components/dashboard/project-card';
import { LatestRequests } from '@/components/overview/latest-requests';
import { TrafficChart } from '@/components/overview/traffic-chart';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { User } from '@/types';

const FIRST_STEPS = [
  ['Create a project', 'It gets its own address for your mock API.'],
  ['Add an endpoint', 'Choose a method, a path and what it answers.'],
  ['Call it', 'Point your app or your tests at the address.'],
];

export default function DashboardClient({ initialUser }: { initialUser: User }) {
  const { data: user } = useUser({ initialData: initialUser });
  const { data: overview, error } = useOverview();
  const { data: projects, error: projectsError } = useProjects();

  if (!user) return null;

  const totals = overview?.totals;
  const isNew = projects?.length === 0;
  const failure = error ?? projectsError;
  // Only projects that log their requests are counted, and logging starts switched off.
  const recorded = projects?.some((p) => p.settings.log_requests);
  const editable = projects?.find((p) => !p.userRole || ['owner', 'admin'].includes(p.userRole));
  const errorRate = totals?.requests ? Math.round((totals.errors / totals.requests) * 100) : 0;

  return (
    <Page>
      <PageHeader
        title={`Hi, ${user.name.split(' ')[0]}`}
        description="What your mock APIs have been up to in the last 14 days."
        actions={
          <>
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href="/dashboard/assistant" />}
            >
              <Sparkles /> Ask the assistant
            </Button>
            <Button nativeButton={false} render={<Link href="/dashboard/projects?new=1" />}>
              <Plus /> New project
            </Button>
          </>
        }
      />

      {failure && <Alert variant="destructive">{failure.message}</Alert>}

      {isNew ? (
        <Card className="overflow-hidden p-6 sm:p-10">
          <h2 className="text-foreground text-lg font-semibold">Your first mock in three steps</h2>
          <ol className="stagger mt-6 grid gap-6 sm:grid-cols-3">
            {FIRST_STEPS.map(([title, text], i) => (
              <li key={title}>
                <span className="bg-primary/10 text-primary flex size-8 items-center justify-center rounded-full text-sm font-semibold">
                  {i + 1}
                </span>
                <p className="text-foreground mt-3 text-sm font-medium">{title}</p>
                <p className="text-muted-foreground mt-1 text-sm">{text}</p>
              </li>
            ))}
          </ol>
        </Card>
      ) : (
        <>
          {(overview || !error) && (
            <>
              <div className="stagger grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                <StatCard
                  label="Projects"
                  icon={FolderOpen}
                  href="/dashboard/projects"
                  value={totals?.projects.toLocaleString()}
                  note={totals && `${totals.endpoints.toLocaleString()} endpoints in total`}
                />
                <StatCard
                  label="Live endpoints"
                  icon={Zap}
                  href="/dashboard/endpoints"
                  value={totals?.activeEndpoints.toLocaleString()}
                  note={
                    totals &&
                    (totals.activeEndpoints === totals.endpoints
                      ? 'All switched on'
                      : `${totals.endpoints - totals.activeEndpoints} switched off`)
                  }
                />
                <StatCard
                  label="Requests"
                  icon={Activity}
                  value={totals?.requests.toLocaleString()}
                  note={
                    totals &&
                    (recorded === false && !totals.requests ? (
                      'Not recorded yet'
                    ) : (
                      <span className="flex items-center gap-1">
                        {totals.errors > 0 && <TriangleAlert className="text-warning size-3.5" />}
                        {totals.errors > 0 ? `${errorRate}% failed` : 'None failed'}
                      </span>
                    ))
                  }
                />
                <StatCard
                  label="Average answer"
                  icon={Timer}
                  value={
                    totals &&
                    (totals.averageMs === null ? '–' : `${totals.averageMs.toLocaleString()} ms`)
                  }
                  note={totals && 'Delays you set are included'}
                />
              </div>

              <div className="stagger grid gap-4 lg:grid-cols-5">
                <Card className="min-w-0 p-5 lg:col-span-3">
                  <h2 className="text-foreground mb-1 text-sm font-semibold">Requests per day</h2>
                  {overview ? (
                    <TrafficChart traffic={overview.traffic} />
                  ) : (
                    <Skeleton className="mt-4 h-52 w-full" />
                  )}
                </Card>

                <Card className="min-w-0 p-5 lg:col-span-2">
                  <h2 className="text-foreground mb-3 flex items-center gap-2 text-sm font-semibold">
                    Latest requests
                    <span className="text-muted-foreground ml-auto flex items-center gap-1.5 text-xs font-normal">
                      <span className="relative flex size-2">
                        <span className="bg-success absolute inline-flex size-full animate-ping rounded-full opacity-60" />
                        <span className="bg-success relative inline-flex size-2 rounded-full" />
                      </span>
                      Live
                    </span>
                  </h2>
                  {!overview ? (
                    <div className="space-y-3">
                      {Array.from({ length: 5 }, (_, i) => (
                        <Skeleton key={i} className="h-9 w-full" />
                      ))}
                    </div>
                  ) : overview.latest.length > 0 ? (
                    <LatestRequests latest={overview.latest.slice(0, 5)} />
                  ) : (
                    <div className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center text-sm">
                      <Radio className="size-5" />
                      {recorded === false ? (
                        <>
                          <p>None of your projects record their requests yet.</p>
                          {editable && (
                            <Link
                              href={`/dashboard/projects/${editable.id}?tab=settings`}
                              className="text-primary font-medium hover:underline"
                            >
                              Switch on “Log requests” in {editable.name}
                            </Link>
                          )}
                        </>
                      ) : (
                        <p>
                          Call a mock in a project that logs its requests, and it shows up here.
                        </p>
                      )}
                    </div>
                  )}
                </Card>
              </div>
            </>
          )}

          {(projects || !projectsError) && (
            <Section
              title="Your projects"
              action={
                <Link
                  href="/dashboard/projects"
                  className="group text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm transition-colors"
                >
                  See all
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              }
            >
              <div className="stagger grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
                {projects
                  ? projects
                      .slice(0, 6)
                      .map((p) => (
                        <ProjectCard
                          key={p.id}
                          project={p}
                          endpoints={overview && (overview.endpointsByProject[p.id] ?? 0)}
                        />
                      ))
                  : Array.from({ length: 3 }, (_, i) => (
                      <Skeleton key={i} className="h-28 w-full rounded-xl" />
                    ))}
              </div>
            </Section>
          )}
        </>
      )}
    </Page>
  );
}
