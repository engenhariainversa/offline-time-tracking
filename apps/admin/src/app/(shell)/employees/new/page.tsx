import { PageBar } from '@repo/ui/shell';
import { pageMetadata, type PageHeader } from '@repo/ui/shell/page-header';
import { EmployeeForm } from '@/components/employee-form';
import { Section } from '@/components/section';
import { api } from '@/lib/api';

const header = {
  title: 'New employee',
  description: 'The punch code is what the employee types on the phone.',
  parents: [{ label: 'Employees', href: '/employees' }],
} satisfies PageHeader;

export const metadata = pageMetadata(header);

export default async function NewEmployeePage() {
  const [{ code }, { supportPoints }] = await Promise.all([api.nextEmployeeCode(), api.supportPoints()]);
  return (
    <>
      <PageBar {...header} />
      <Section title="Details">
        <EmployeeForm employee={null} suggestedCode={code} supportPoints={supportPoints.filter((sp) => sp.active)} />
      </Section>
    </>
  );
}
