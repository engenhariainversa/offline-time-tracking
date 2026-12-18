import Link from 'next/link';
import { Button } from '@repo/ui/components/button';
import { Input } from '@repo/ui/components/input';
import { PageBar } from '@repo/ui/shell';
import { pageMetadata, type PageHeader } from '@repo/ui/shell/page-header';
import { EmployeesTable } from '@/components/employees-table';
import { NativeSelect } from '@/components/form-field';
import { Section } from '@/components/section';
import { api } from '@/lib/api';

const header = {
  title: 'Employees',
  description: 'Who can punch, with the code each one types on the phone.',
} satisfies PageHeader;

export const metadata = pageMetadata(header);

type Props = { searchParams: Promise<{ point?: string; status?: string; q?: string }> };

export default async function EmployeesPage({ searchParams }: Props) {
  const { point = '', status = 'active', q = '' } = await searchParams;
  const active = status === 'all' ? undefined : status === 'inactive' ? 'false' : 'true';
  const [{ employees }, { supportPoints }] = await Promise.all([
    api.employees({ supportPointId: point || undefined, active, q: q.trim() || undefined }),
    api.supportPoints(),
  ]);
  const pointName = new Map(supportPoints.map((sp) => [sp.id, sp.name]));

  return (
    <>
      <PageBar {...header}>
        <Button asChild size="sm">
          <Link href="/employees/new">New employee</Link>
        </Button>
      </PageBar>
      <Section title={`Employees (${employees.length})`}>
        {/* Plain GET form: filters live in the URL and need no client JS. */}
        <form method="get" className="flex flex-wrap items-end gap-2 py-3">
          <NativeSelect name="point" defaultValue={point} aria-label="Support point" className="w-auto">
            <option value="">All support points</option>
            {supportPoints.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect name="status" defaultValue={status} aria-label="Status" className="w-auto">
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="all">All</option>
          </NativeSelect>
          <Input name="q" defaultValue={q} placeholder="Name, code or registration" className="w-64" />
          <Button type="submit" variant="outline">
            Filter
          </Button>
        </form>
        <EmployeesTable employees={employees} pointName={pointName} emptyTitle="No employees match these filters" />
      </Section>
    </>
  );
}
