import Link from 'next/link';
import { Button } from '@repo/ui/components/button';
import { PageBar } from '@repo/ui/shell';
import { pageMetadata, type PageHeader } from '@repo/ui/shell/page-header';
import { Section } from '@/components/section';
import { SupportPointsTable } from '@/components/support-points-table';
import { api } from '@/lib/api';

const header = {
  title: 'Support points',
  description: 'Where employees clock in. Open one to see its employees.',
} satisfies PageHeader;

export const metadata = pageMetadata(header);

/** List behind the "Support points" nav item; the detail pages use it as their breadcrumb parent. */
export default async function SupportPointsPage() {
  const { supportPoints } = await api.supportPoints();
  return (
    <>
      <PageBar {...header}>
        <Button asChild size="sm">
          <Link href="/support-points/new">New support point</Link>
        </Button>
      </PageBar>
      <Section title={`All support points (${supportPoints.length})`}>
        <SupportPointsTable supportPoints={supportPoints} />
      </Section>
    </>
  );
}
