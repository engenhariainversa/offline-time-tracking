import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PageBar } from '@repo/ui/shell';
import { pageMetadata, type PageHeader } from '@repo/ui/shell/page-header';
import { DeviceStatusBadge } from '@/components/device-status-badge';
import { Facts } from '@/components/facts';
import { RevokeDeviceButton } from '@/components/revoke-device-button';
import { Section } from '@/components/section';
import { SyncBatchesTable } from '@/components/sync-batches-table';
import { api } from '@/lib/api';
import { formatInZone } from '@/lib/time';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ before?: string }> };

// The API has no GET /devices/:id: the device and its point come from the lists (cached per request).
const loadDevice = cache(async (id: string) => {
  const [{ devices }, { supportPoints }] = await Promise.all([api.devices(), api.supportPoints()]);
  const device = devices.find((d) => d.id === id);
  if (!device) notFound();
  return { device, supportPoint: supportPoints.find((sp) => sp.id === device.supportPointId) ?? null };
});

async function headerFor(id: string): Promise<PageHeader> {
  const { device, supportPoint } = await loadDevice(id);
  return {
    title: device.name,
    description: supportPoint ? `Phone at ${supportPoint.name}` : 'Phone',
    parents: [{ label: 'Devices', href: '/devices' }],
  };
}

export async function generateMetadata({ params }: Props) {
  return pageMetadata(await headerFor((await params).id));
}

export default async function DevicePage({ params, searchParams }: Props) {
  const { id } = await params;
  const { before } = await searchParams;
  const [header, { device, supportPoint }, { batches, nextBefore }] = await Promise.all([
    headerFor(id),
    loadDevice(id),
    api.deviceSyncBatches(id, before),
  ]);
  const tz = supportPoint?.timeZone ?? 'UTC';
  const at = (iso: string | null) => (iso ? formatInZone(iso, tz) : '—');

  return (
    <>
      <PageBar {...header}>
        {device.status !== 'revoked' ? <RevokeDeviceButton id={device.id} name={device.name} /> : null}
      </PageBar>
      <div className="flex flex-col gap-6">
        <Section title="Device">
          <Facts
            items={[
              ['Status', <DeviceStatusBadge key="s" status={device.status} />],
              ['Support point', supportPoint?.name ?? '—'],
              ['Registered', at(device.assignedAt)],
              ['Last seen', device.lastSeenAt ? at(device.lastSeenAt) : 'Never'],
              ['Last sync', device.lastSyncAt ? at(device.lastSyncAt) : 'Never'],
              ['Waiting on phone', device.lastQueueSize ?? '—'],
              ['App version', device.appVersion ?? '—'],
              ...(device.revokedAt ? [['Revoked', at(device.revokedAt)] as [string, string]] : []),
            ]}
          />
        </Section>
        <Section
          title={before ? 'Older syncs' : 'Syncs'}
          action={
            before ? (
              <Link href={`/devices/${id}`} className="text-sm text-primary-ink hover:underline">
                Latest
              </Link>
            ) : null
          }
        >
          <SyncBatchesTable batches={batches} timeZone={tz} />
          {nextBefore ? (
            <div className="py-3">
              <Link
                href={`/devices/${id}?before=${encodeURIComponent(nextBefore)}`}
                className="text-sm text-primary-ink hover:underline"
              >
                Older
              </Link>
            </div>
          ) : null}
        </Section>
      </div>
    </>
  );
}
