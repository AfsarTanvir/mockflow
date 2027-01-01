import { Plus, Upload, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ListSkeleton } from '@/components/layout/list-skeleton';
import { useEndpointStatus } from '@/query/endpoints';
import type { Endpoint } from '@/types';
import { EndpointRow, type SchedulerAvailability } from './endpoint-row';
import type { EndpointFormPayload } from './endpoint-form';

interface EndpointListProps {
  endpoints: Endpoint[];
  projectId: string;
  isLoading: boolean;
  canWrite: boolean;
  mockBaseUrl: string;
  editingId: string | null;
  scenariosOpenId: string | null;
  schedulesOpenId: string | null;
  scheduler: SchedulerAvailability;
  isUpdating: boolean;
  updateError?: Error | null;
  onToggle: (id: string) => void;
  onEditClick: (id: string) => void;
  onScenariosClick: (id: string) => void;
  onSchedulesClick: (id: string) => void;
  onDelete: (endpoint: Endpoint) => void;
  onUpdate: (id: string, data: EndpointFormPayload) => void;
  onCreateFirst: () => void;
  /** Left out for those who can't import. */
  onImport?: () => void;
}

export function EndpointList({
  endpoints,
  projectId,
  isLoading,
  canWrite,
  mockBaseUrl,
  editingId,
  scenariosOpenId,
  schedulesOpenId,
  scheduler,
  isUpdating,
  updateError,
  onToggle,
  onEditClick,
  onScenariosClick,
  onSchedulesClick,
  onDelete,
  onUpdate,
  onCreateFirst,
  onImport,
}: EndpointListProps) {
  const { data: statuses } = useEndpointStatus(projectId);

  if (isLoading) return <ListSkeleton rows={4} rowClassName="h-[76px]" />;

  if (endpoints.length === 0) {
    return (
      <EmptyState
        icon={Zap}
        title="No endpoints yet"
        description={
          canWrite
            ? onImport
              ? 'Add one by hand, or bring in an OpenAPI or Postman file.'
              : 'Add one: a method, a path and what it answers.'
            : 'Nobody has added an endpoint to this project.'
        }
        action={
          canWrite && (
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={onCreateFirst}>
                <Plus /> Add your first endpoint
              </Button>
              {onImport && (
                <Button variant="outline" onClick={onImport}>
                  <Upload /> Import a file
                </Button>
              )}
            </div>
          )
        }
      />
    );
  }

  return (
    <div className="stagger space-y-2">
      {endpoints.map((ep) => (
        <EndpointRow
          key={ep.id}
          endpoint={ep}
          status={statuses?.find((s) => s.endpointId === ep.id)}
          projectId={projectId}
          mockBaseUrl={mockBaseUrl}
          canWrite={canWrite}
          isEditing={editingId === ep.id}
          isScenariosOpen={scenariosOpenId === ep.id}
          isSchedulesOpen={schedulesOpenId === ep.id}
          scheduler={scheduler}
          isUpdating={isUpdating}
          updateError={updateError}
          onToggle={onToggle}
          onEditClick={onEditClick}
          onScenariosClick={onScenariosClick}
          onSchedulesClick={onSchedulesClick}
          onDelete={onDelete}
          onUpdate={onUpdate}
        />
      ))}
    </div>
  );
}
