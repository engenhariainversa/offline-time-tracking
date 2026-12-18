import { Badge } from '@repo/ui/components/badge';

/** State is color + text, never color alone. */
export function StatusBadge({ active }: { active: boolean }) {
  return <Badge variant={active ? 'success' : 'muted'}>{active ? 'Active' : 'Inactive'}</Badge>;
}
