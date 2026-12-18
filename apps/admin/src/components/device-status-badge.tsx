import type { DeviceStatus } from '@repo/api-contract';
import { Badge } from '@repo/ui/components/badge';

const LABELS: Record<DeviceStatus, { label: string; variant: 'success' | 'muted' | 'destructive' }> = {
  pending: { label: 'Waiting for pairing', variant: 'muted' },
  active: { label: 'Active', variant: 'success' },
  revoked: { label: 'Revoked', variant: 'destructive' },
};

/** State is color + text, never color alone. */
export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  const { label, variant } = LABELS[status];
  return <Badge variant={variant}>{label}</Badge>;
}
