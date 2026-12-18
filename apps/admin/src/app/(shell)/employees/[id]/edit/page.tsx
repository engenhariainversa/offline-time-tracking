import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PageBar } from '@repo/ui/shell';
import { pageMetadata, type PageHeader } from '@repo/ui/shell/page-header';
import { EmployeeForm } from '@/components/employee-form';
import { Section } from '@/components/section';
import { api } from '@/lib/api';

type Props = { params: Promise<{ id: string }> };

// The API has no GET /employees/:id: the list (active and inactive) is small enough per company.
const loadEmployee = cache(async (id: string) => {
  const { employees } = await api.employees();
  const employee = employees.find((e) => e.id === id);
  if (!employee) notFound();
  return employee;
});

async function headerFor(id: string): Promise<PageHeader> {
  const employee = await loadEmployee(id);
  return {
    title: `Edit ${employee.name}`,
    description: 'Name, punch code, registration, home point and status.',
    parents: [{ label: 'Employees', href: '/employees' }],
  };
}

export async function generateMetadata({ params }: Props) {
  return pageMetadata(await headerFor((await params).id));
}

export default async function EditEmployeePage({ params }: Props) {
  const { id } = await params;
  const [header, employee, { supportPoints }] = await Promise.all([
    headerFor(id),
    loadEmployee(id),
    api.supportPoints(),
  ]);
  return (
    <>
      <PageBar {...header} />
      <Section title="Details">
        <EmployeeForm employee={employee} supportPoints={supportPoints} />
      </Section>
    </>
  );
}
