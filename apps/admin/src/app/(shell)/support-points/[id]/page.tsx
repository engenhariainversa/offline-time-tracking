import { Users } from 'lucide-react';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@repo/ui/components/table';
import { PageBar } from '@repo/ui/shell';
import { pageMetadata, type PageHeader } from '@repo/ui/shell/page-header';
import { EmptyState } from '@/components/empty-state';
import { Section } from '@/components/section';
import { StatusBadge } from '@/components/status-badge';
import { api } from '@/lib/api';

type Props = { params: Promise<{ id: string }> };

// `cache`: generateMetadata and the page look the support point up once per request.
const loadSupportPoint = cache(async (id: string) => {
  const { supportPoints } = await api.supportPoints();
  const supportPoint = supportPoints.find((sp) => sp.id === id);
  if (!supportPoint) notFound();
  return supportPoint;
});

/** Detail: the navbar title is the support point; "Support points" is the breadcrumb (a back button on phones). */
async function headerFor(id: string): Promise<PageHeader> {
  const supportPoint = await loadSupportPoint(id);
  return {
    title: supportPoint.name,
    description: supportPoint.address ?? 'No address',
    parents: [{ label: 'Support points', href: '/support-points' }],
  };
}

export async function generateMetadata({ params }: Props) {
  return pageMetadata(await headerFor((await params).id));
}

export default async function SupportPointPage({ params }: Props) {
  const { id } = await params;
  const header = await headerFor(id);
  const { employees } = await api.employees(id);

  return (
    <>
      <PageBar {...header} />
      <Section title={`Employees (${employees.length})`}>
        {employees.length === 0 ? (
          <EmptyState icon={Users} title="No employees at this support point">
            Employees show up here once they are registered to this support point.
          </EmptyState>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Registration</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {employees.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="font-mono text-muted-foreground">{e.registration}</TableCell>
                  <TableCell className="font-medium">{e.name}</TableCell>
                  <TableCell>{e.role ?? '—'}</TableCell>
                  <TableCell className="text-right">
                    <StatusBadge active={e.active} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </>
  );
}
