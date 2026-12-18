import { PageBar } from '@repo/ui/shell';
import { pageMetadata, type PageHeader } from '@repo/ui/shell/page-header';
import { DevicesTable } from '@/components/devices-table';
import { Section } from '@/components/section';
import { api } from '@/lib/api';

const header = {
  title: 'Devices',
  description: 'Phones that record punches. Open one to see its syncs.',
} satisfies PageHeader;

export const metadata = pageMetadata(header);

export default async function DevicesPage() {
  const [{ devices }, { supportPoints }] = await Promise.all([api.devices(), api.supportPoints()]);
  const pointName = new Map(supportPoints.map((sp) => [sp.id, sp.name]));
  return (
    <>
      <PageBar {...header} />
      <Section title={`All devices (${devices.length})`}>
        <DevicesTable devices={devices} pointName={pointName} />
      </Section>
    </>
  );
}
