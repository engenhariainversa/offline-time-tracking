import { PageBar } from '@repo/ui/shell';
import { pageMetadata, type PageHeader } from '@repo/ui/shell/page-header';
import { Section } from '@/components/section';
import { SupportPointForm } from '@/components/support-point-form';

const header = {
  title: 'New support point',
  description: 'A place where employees clock in.',
  parents: [{ label: 'Support points', href: '/support-points' }],
} satisfies PageHeader;

export const metadata = pageMetadata(header);

export default function NewSupportPointPage() {
  return (
    <>
      <PageBar {...header} />
      <Section title="Details">
        <SupportPointForm supportPoint={null} />
      </Section>
    </>
  );
}
