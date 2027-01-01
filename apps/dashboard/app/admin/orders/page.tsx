import { ShoppingCart } from 'lucide-react';

import { Page, PageHeader } from '@/components/layout/page';
import { EmptyState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';

export default function AdminOrdersPage() {
  return (
    <Page>
      <PageHeader
        title="Orders"
        description="Track and manage customer orders across the platform."
        actions={<Badge variant="warning">Coming soon</Badge>}
      />
      <EmptyState
        icon={ShoppingCart}
        title="Orders are coming soon"
        description="There is no commerce data yet. Once orders ship, you'll be able to browse and manage every order from here."
      />
    </Page>
  );
}
