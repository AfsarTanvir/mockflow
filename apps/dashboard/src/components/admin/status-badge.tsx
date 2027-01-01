import { Badge } from '@/components/ui/badge';
import type { ProfileStatus } from '@/types';

const STATUS_VARIANT: Record<ProfileStatus, 'success' | 'warning' | 'muted'> = {
  active: 'success',
  suspended: 'warning',
  inactive: 'muted',
};

export function StatusBadge({ status }: { status: ProfileStatus }) {
  return (
    <Badge variant={STATUS_VARIANT[status]} className="capitalize">
      {status}
    </Badge>
  );
}
