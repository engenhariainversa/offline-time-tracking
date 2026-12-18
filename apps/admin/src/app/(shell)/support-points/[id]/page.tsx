import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Button } from '@repo/ui/components/button';
import { PageBar } from '@repo/ui/shell';
import { pageMetadata, type PageHeader } from '@repo/ui/shell/page-header';
import { DevicesTable } from '@/components/devices-table';
import { EmployeesTable } from '@/components/employees-table';
import { Section } from '@/components/section';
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
    description: `${supportPoint.address ?? 'No address'} · ${supportPoint.timeZone}${supportPoint.active ? '' : ' · Inactive'}`,
    parents: [{ label: 'Support points', href: '/support-points' }],
  };
}

export async function generateMetadata({ params }: Props) {
  return pageMetadata(await headerFor((await params).id));
}

export default async function SupportPointPage({ params }: Props) {
  const { id } = await params;
  const [header, { employees }, { devices }] = await Promise.all([
    headerFor(id),
    api.employees({ supportPointId: id }),
    api.devices(),
  ]);
  const here = devices.filter((d) => d.supportPointId === id);

  return (
    <>
      <PageBar {...header}>
        <Button asChild size="sm" variant="outline">
          <Link href={`/support-points/${id}/edit`}>Edit</Link>
        </Button>
      </PageBar>
      <div className="flex flex-col gap-6">
        <Section title={`Employees based here (${employees.length})`}>
          <EmployeesTable employees={employees} emptyTitle="No employees based at this support point" />
        </Section>
        <Section title={`Devices (${here.length})`}>
          <DevicesTable devices={here} />
        </Section>
      </div>
    </>
  );
}
