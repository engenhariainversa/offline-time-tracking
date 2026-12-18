import type { Device } from '@repo/api-contract';
import { Smartphone } from 'lucide-react';
import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@repo/ui/components/table';
import { formatDateTime } from '@/lib/format';
import { DeviceStatusBadge } from './device-status-badge';
import { EmptyState } from './empty-state';

export function DevicesTable({ devices, pointName }: { devices: Device[]; pointName?: Map<string, string> }) {
  if (devices.length === 0) {
    return (
      <EmptyState icon={Smartphone} title="No phone registered yet">
        Sign in on the mobile app and pick a support point to register one.
      </EmptyState>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Device</TableHead>
          {pointName ? <TableHead>Support point</TableHead> : null}
          <TableHead>Status</TableHead>
          <TableHead>Last sync</TableHead>
          <TableHead className="text-right">Waiting on phone</TableHead>
          <TableHead>App version</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {devices.map((d) => (
          <TableRow key={d.id}>
            <TableCell>
              <Link href={`/devices/${d.id}`} className="font-medium text-primary-ink hover:underline">
                {d.name}
              </Link>
            </TableCell>
            {pointName ? <TableCell>{pointName.get(d.supportPointId) ?? '—'}</TableCell> : null}
            <TableCell>
              <DeviceStatusBadge status={d.status} />
            </TableCell>
            <TableCell className="text-muted-foreground">
              {d.lastSyncAt ? formatDateTime(d.lastSyncAt) : 'Never'}
            </TableCell>
            <TableCell className="text-right tabular-nums">{d.lastQueueSize ?? '—'}</TableCell>
            <TableCell className="text-muted-foreground">{d.appVersion ?? '—'}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
