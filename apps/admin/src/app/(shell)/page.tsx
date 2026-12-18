import { Smartphone } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@repo/ui/components/table';
import { PageBar } from '@repo/ui/shell';
import { pageMetadata, type PageHeader } from '@repo/ui/shell/page-header';
import { EmptyState } from '@/components/empty-state';
import { Section } from '@/components/section';
import { Stat } from '@/components/stat';
import { SupportPointsTable } from '@/components/support-points-table';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';

/** Header declared once: navbar (<PageBar>) and browser tab (metadata). The description names the company. */
async function header(): Promise<PageHeader> {
  const { company } = await api.me();
  const doc = company.document ? ` (${company.document})` : '';
  return { title: 'Overview', description: `${company.name}${doc}: support points, employees and phones.` };
}

export async function generateMetadata() {
  return pageMetadata(await header());
}

export default async function OverviewPage() {
  const [head, { supportPoints }, { devices }] = await Promise.all([header(), api.supportPoints(), api.devices()]);
  const employees = supportPoints.reduce((sum, sp) => sum + sp.employeeCount, 0);
  const pointName = new Map(supportPoints.map((sp) => [sp.id, sp.name]));

  return (
    <>
      <PageBar {...head} />
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Stat label="Support points" value={supportPoints.length} />
          <Stat label="Active employees" value={employees} />
          <Stat label="Assigned devices" value={devices.length} />
        </div>

        <Section title="Support points">
          <SupportPointsTable supportPoints={supportPoints} />
        </Section>

        <Section title="Devices">
          {devices.length === 0 ? (
            <EmptyState icon={Smartphone} title="No phone assigned yet">
              Sign in on the mobile app and pick a support point to assign one.
            </EmptyState>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Device</TableHead>
                  <TableHead>Support point</TableHead>
                  <TableHead>Assigned</TableHead>
                  <TableHead>Last sync</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {devices.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.name}</TableCell>
                    <TableCell>{pointName.get(d.supportPointId) ?? '—'}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDateTime(d.assignedAt)}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {d.lastSeenAt ? formatDateTime(d.lastSeenAt) : 'Never'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Section>
      </div>
    </>
  );
}
