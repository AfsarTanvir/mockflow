'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useStoredFlag } from '@/hooks/use-stored-flag';
import { cn } from '@/lib/utils';
import type { Overview, Project } from '@/types';

type Step = { title: string; text: string; done: boolean; action: string; href: string };

/**
 * What to do with a new account, ticked off as it happens. Gone when all of it is done or when
 * they close it; the browser remembers that, because quiet weeks set the request count back to 0.
 */
export function FirstSteps({
  userId,
  projects,
  totals,
}: {
  userId: string;
  projects: Project[];
  totals: Overview['totals'];
}) {
  const [hidden, hide] = useStoredFlag(`mockflow-first-steps-done:${userId}`);

  const project = projects.find((p) => p.userRole !== 'viewer');
  const home = project ? `/dashboard/projects/${project.id}` : '/dashboard/projects';
  const canRecord = !project?.userRole || ['owner', 'admin'].includes(project.userRole);
  const needsLogging = !!project && canRecord && !projects.some((p) => p.settings.log_requests);

  const steps: Step[] = [
    {
      title: 'Create a project',
      text: 'It gets its own address for your mock API.',
      done: projects.length > 0,
      action: 'Create a project',
      href: '/dashboard/projects?new=1',
    },
    {
      title: 'Add an endpoint',
      text: 'Choose a method, a path and what it answers.',
      done: totals.endpoints > 0,
      action: 'Open the project',
      href: home,
    },
    {
      title: 'Call it',
      text: needsLogging
        ? 'Switch on “Log requests” in the project first, so your calls show up here.'
        : 'Copy its address into your app or your tests.',
      done: totals.requests > 0,
      action: needsLogging ? 'Open its settings' : 'Get the address',
      href: needsLogging ? `${home}?tab=settings` : home,
    },
  ];
  const done = steps.filter((s) => s.done).length;
  const next = steps.findIndex((s) => !s.done);
  const allDone = next === -1;
  useEffect(() => {
    if (allDone && !hidden) hide();
  }, [allDone, hidden, hide]);

  // Someone who can only look has nothing to set up. A new account always sees the steps.
  const onlyLooking = projects.length > 0 && !project;
  if (allDone || onlyLooking || (hidden && projects.length > 0)) return null;

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <h2 className="text-foreground font-semibold">Your first mock in three steps</h2>
        <span className="text-muted-foreground shrink-0 text-sm">{done} of 3 done</span>
        {projects.length > 0 && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground -my-1 -mr-1 ml-auto"
            aria-label="Hide the first steps"
            title="Hide"
            onClick={hide}
          >
            <X />
          </Button>
        )}
      </div>
      <ol className="stagger mt-5 grid gap-5 sm:grid-cols-3">
        {steps.map((step, i) => (
          <li key={step.title} className="flex gap-3 sm:block">
            <span
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                step.done ? 'bg-success/15 text-success' : 'bg-primary/10 text-primary'
              )}
            >
              {step.done ? <Check className="size-4" aria-label="Done" /> : i + 1}
            </span>
            <div className="sm:mt-3">
              <p className="text-foreground text-sm font-medium">{step.title}</p>
              <p className="text-muted-foreground mt-1 text-sm">{step.text}</p>
              {i === next && (
                <Button
                  size="sm"
                  className="mt-3"
                  nativeButton={false}
                  render={<Link href={step.href} />}
                >
                  {step.action}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
