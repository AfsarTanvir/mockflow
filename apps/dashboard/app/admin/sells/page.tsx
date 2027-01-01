import { Receipt } from 'lucide-react';

import { Page, PageHeader } from '@/components/layout/page';
import { EmptyState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';

export default function AdminSellsPage() {
  return (
    <Page>
      <PageHeader
        title="Sells"
        description="Revenue and sales performance across the platform."
        actions={<Badge variant="warning">Coming soon</Badge>}
      />
      <EmptyState
        icon={Receipt}
        title="Sales reporting is coming soon"
        description="There is no commerce data yet. Once billing ships, sales and revenue breakdowns will appear here."
      />
    </Page>
  );
}
