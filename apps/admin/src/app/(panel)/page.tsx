import Link from 'next/link';
import { Badge, Card, Stat } from '@/components/shell';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';

export default async function OverviewPage() {
  const [{ company }, { supportPoints }, { devices }] = await Promise.all([
    api.me(),
    api.supportPoints(),
    api.devices(),
  ]);
  const employees = supportPoints.reduce((sum, sp) => sum + sp.employeeCount, 0);
  const pointName = new Map(supportPoints.map((sp) => [sp.id, sp.name]));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{company.name}</h1>
        {company.document ? <p className="mt-1 font-mono text-sm text-text-muted">{company.document}</p> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Support points" value={supportPoints.length} />
        <Stat label="Active employees" value={employees} />
        <Stat label="Assigned devices" value={devices.length} />
      </div>

      <Card title="Support points">
        <table className="w-full text-left text-sm">
          <thead className="text-text-muted">
            <tr>
              <th className="pb-2 font-medium">Name</th>
              <th className="pb-2 font-medium">Address</th>
              <th className="pb-2 text-right font-medium">Employees</th>
              <th className="pb-2 text-right font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {supportPoints.map((sp) => (
              <tr key={sp.id} className="border-t border-border">
                <td className="py-3">
                  <Link href={`/support-points/${sp.id}`} className="font-medium text-primary hover:underline">
                    {sp.name}
                  </Link>
                </td>
                <td className="py-3 text-text-muted">{sp.address ?? '—'}</td>
                <td className="py-3 text-right tabular-nums">{sp.employeeCount}</td>
                <td className="py-3 text-right">
                  <Badge tone={sp.active ? 'success' : 'muted'}>{sp.active ? 'Active' : 'Inactive'}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card title="Devices">
        {devices.length === 0 ? (
          <p className="text-sm text-text-muted">
            No phone assigned yet. Sign in on the mobile app and pick a support point to assign one.
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-text-muted">
              <tr>
                <th className="pb-2 font-medium">Device</th>
                <th className="pb-2 font-medium">Support point</th>
                <th className="pb-2 font-medium">Assigned</th>
                <th className="pb-2 font-medium">Last sync</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((d) => (
                <tr key={d.id} className="border-t border-border">
                  <td className="py-3 font-medium">{d.name}</td>
                  <td className="py-3">{pointName.get(d.supportPointId) ?? '—'}</td>
                  <td className="py-3 text-text-muted">{formatDateTime(d.assignedAt)}</td>
                  <td className="py-3 text-text-muted">{d.lastSeenAt ? formatDateTime(d.lastSeenAt) : 'Never'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
