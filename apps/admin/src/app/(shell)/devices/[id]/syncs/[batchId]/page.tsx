import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PageBar } from '@repo/ui/shell';
import { pageMetadata, type PageHeader } from '@repo/ui/shell/page-header';
import { Facts } from '@/components/facts';
import { Section } from '@/components/section';
import { SyncItemsTable } from '@/components/sync-items-table';
import { api, ApiError } from '@/lib/api';
import { formatInZone, formatSkew } from '@/lib/time';

type Props = { params: Promise<{ id: string; batchId: string }> };

const loadBatch = cache(async (id: string, batchId: string) => {
  try {
    const detail = await api.syncBatch(batchId);
    if (detail.device.id !== id) notFound();
    return detail;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
});

async function headerFor(id: string, batchId: string): Promise<PageHeader> {
  const { batch, device, supportPoint } = await loadBatch(id, batchId);
  return {
    title: `Sync ${formatInZone(batch.receivedAt, supportPoint.timeZone)}`,
    description: `${batch.entryCount} entries uploaded by ${device.name}.`,
    parents: [
      { label: 'Devices', href: '/devices' },
      { label: device.name, href: `/devices/${device.id}` },
    ],
  };
}

export async function generateMetadata({ params }: Props) {
  const { id, batchId } = await params;
  return pageMetadata(await headerFor(id, batchId));
}

export default async function SyncBatchPage({ params }: Props) {
  const { id, batchId } = await params;
  const [header, { batch, device, supportPoint, items }, { supportPoints }] = await Promise.all([
    headerFor(id, batchId),
    loadBatch(id, batchId),
    api.supportPoints(),
  ]);
  const tz = supportPoint.timeZone;
  const pointName = new Map(supportPoints.map((sp) => [sp.id, sp.name]));

  return (
    <>
      <PageBar {...header} />
      <div className="flex flex-col gap-6">
        <Section title="Sync">
          <Facts
            items={[
              ['Received', formatInZone(batch.receivedAt, tz)],
              ['Phone sent', formatInZone(batch.deviceSentAt, tz)],
              ['Phone clock', formatSkew(batch.clockSkewMs)],
              ['Support point', supportPoint.name],
              [
                'Entries',
                `${batch.entryCount} (${batch.acceptedCount} accepted, ${batch.duplicateCount} duplicate, ${batch.rejectedCount} rejected)`,
              ],
              ['Waiting on phone after', batch.queueSize],
              ['App version', batch.appVersion ?? '—'],
              [
                'Batch id',
                <span key="id" className="font-mono text-xs">
                  {batch.id}
                </span>,
              ],
            ]}
          />
        </Section>
        <Section title={`Entries (${items.length})`}>
          <SyncItemsTable items={items} deviceId={device.id} timeZone={tz} pointName={pointName} />
        </Section>
      </div>
    </>
  );
}
