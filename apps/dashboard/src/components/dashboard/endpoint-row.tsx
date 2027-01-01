import { Activity, CalendarClock, GitBranch, Pencil, Timer, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CopyButton } from '@/components/ui/copy-button';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { formatAgo, formatDateTime } from '@/lib/format';
import type { Endpoint, EndpointStatus } from '@/types';
import { MethodBadge } from './method-badge';
import { StatusCode } from './status-code';
import { EndpointForm, type EndpointFormPayload } from './endpoint-form';
import { ScenariosManager } from './scenarios-manager';
import { ScheduledCallsPanel } from './scheduled-calls-panel';

export type SchedulerAvailability = { available: boolean; message: string };

interface EndpointRowProps {
  endpoint: Endpoint;
  /** Missing until it has loaded. */
  status?: EndpointStatus;
  projectId: string;
  mockBaseUrl: string;
  canWrite: boolean;
  isEditing: boolean;
  isScenariosOpen: boolean;
  isSchedulesOpen: boolean;
  scheduler: SchedulerAvailability;
  isUpdating: boolean;
  updateError?: Error | null;
  onToggle: (id: string) => void;
  onEditClick: (id: string) => void;
  onScenariosClick: (id: string) => void;
  onSchedulesClick: (id: string) => void;
  onDelete: (endpoint: Endpoint) => void;
  onUpdate: (id: string, data: EndpointFormPayload) => void;
}

export function EndpointRow({
  endpoint: ep,
  status,
  projectId,
  mockBaseUrl,
  canWrite,
  isEditing,
  isScenariosOpen,
  isSchedulesOpen,
  scheduler,
  isUpdating,
  updateError,
  onToggle,
  onEditClick,
  onScenariosClick,
  onSchedulesClick,
  onDelete,
  onUpdate,
}: EndpointRowProps) {
  const name = `${ep.method} ${ep.path}`;
  const url = `${mockBaseUrl}${ep.path}`;
  const expanded = isEditing || isScenariosOpen || isSchedulesOpen;
  // An open panel stays closable even if the scheduler goes away meanwhile.
  const scheduleDisabled = !scheduler.available && !isSchedulesOpen;
  const scheduleButton = (
    <Button
      variant="ghost"
      size="sm"
      aria-expanded={isSchedulesOpen}
      disabled={scheduleDisabled}
      onClick={() => onSchedulesClick(ep.id)}
    >
      <CalendarClock /> Schedule
    </Button>
  );

  return (
    <div className={cn('surface overflow-hidden', expanded && 'border-primary/40')}>
      <div
        className={cn(
          'flex flex-wrap items-center gap-x-4 gap-y-3 p-4',
          expanded && 'bg-muted/40 border-b'
        )}
      >
        <div
          className={cn(
            'flex min-w-0 flex-1 basis-72 items-start gap-3 transition-opacity sm:items-center sm:gap-4',
            !ep.isActive && 'opacity-50'
          )}
        >
          <MethodBadge method={ep.method} />
          <div className="min-w-0 flex-1">
            <p className="text-foreground font-mono text-sm break-all">{ep.path}</p>
            <p className="text-muted-foreground mt-0.5 font-mono text-xs break-all">{url}</p>
            {status && <StatusLabels status={status} />}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <CopyButton text={url} label="Copy URL" />
            {ep.delayMs > 0 && (
              <span className="text-muted-foreground hidden items-center gap-1 text-xs sm:flex">
                <Timer className="size-3.5" />
                {ep.delayMaxMs != null ? `${ep.delayMs}-${ep.delayMaxMs} ms` : `${ep.delayMs} ms`}
              </span>
            )}
            <StatusCode code={ep.statusCode} />
          </div>
        </div>

        <div className="ml-auto flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={isScenariosOpen}
            onClick={() => onScenariosClick(ep.id)}
          >
            <GitBranch /> Scenarios
          </Button>

          {scheduleDisabled ? (
            // Disabled buttons get no pointer events, so the wrapper carries the tooltip.
            <Tooltip>
              <TooltipTrigger render={<span className="inline-flex" tabIndex={0} />}>
                {scheduleButton}
              </TooltipTrigger>
              <TooltipContent>{scheduler.message}</TooltipContent>
            </Tooltip>
          ) : (
            scheduleButton
          )}

          {canWrite ? (
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Edit ${name}`}
                title="Edit"
                className="text-muted-foreground"
                aria-expanded={isEditing}
                onClick={() => onEditClick(ep.id)}
              >
                <Pencil />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete ${name}`}
                title="Delete"
                className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onClick={() => onDelete(ep)}
              >
                <Trash2 />
              </Button>
              <Switch
                className="ml-2"
                aria-label={`${name} answers requests`}
                title={ep.isActive ? 'On: answers requests' : 'Off: answers 404'}
                checked={ep.isActive}
                onCheckedChange={() => onToggle(ep.id)}
              />
            </>
          ) : (
            !ep.isActive && <Badge variant="muted">Off</Badge>
          )}
        </div>
      </div>

      {isEditing && canWrite && (
        <div className="animate-in fade-in slide-in-from-top-1 px-4 py-5 duration-200 ease-out motion-reduce:animate-none sm:px-6">
          <EndpointForm
            mode="edit"
            initialValues={ep}
            onSubmit={(data) => onUpdate(ep.id, data)}
            onCancel={() => onEditClick(ep.id)}
            isPending={isUpdating}
            error={updateError}
          />
        </div>
      )}

      {isScenariosOpen && (
        <div className="animate-in fade-in slide-in-from-top-1 px-4 py-5 duration-200 ease-out motion-reduce:animate-none sm:px-6">
          <ScenariosManager endpointId={ep.id} canWrite={canWrite} />
        </div>
      )}

      {isSchedulesOpen && (
        <div className="animate-in fade-in slide-in-from-top-1 px-4 py-5 duration-200 ease-out motion-reduce:animate-none sm:px-6">
          <ScheduledCallsPanel
            projectId={projectId}
            endpoint={ep}
            mockBaseUrl={mockBaseUrl}
            canWrite={canWrite}
            schedulerAvailable={scheduler.available}
            schedulerMessage={scheduler.message}
          />
        </div>
      )}
    </div>
  );
}

/** Which scenario answers, whether calls are scheduled, and when the endpoint was last called. */
function StatusLabels({ status }: { status: EndpointStatus }) {
  const { activeScenario, activeScheduledCalls, lastHitAt } = status;
  if (!activeScenario && !activeScheduledCalls && !lastHitAt) return null;
  return (
    <div className="animate-in fade-in mt-2 flex flex-wrap items-center gap-1.5 duration-300 motion-reduce:animate-none">
      {activeScenario && (
        <Badge variant="warning" className="max-w-full" title="Answers instead of the endpoint">
          <GitBranch className="shrink-0" />
          <span className="truncate">Scenario: {activeScenario.name}</span>
        </Badge>
      )}
      {activeScheduledCalls > 0 && (
        <Badge variant="info">
          <CalendarClock /> {activeScheduledCalls} scheduled
        </Badge>
      )}
      {lastHitAt && (
        <Badge variant="muted" title={formatDateTime(lastHitAt)}>
          <Activity /> Called {formatAgo(lastHitAt)}
        </Badge>
      )}
    </div>
  );
}
