import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, Card } from '@/components/shell';
import { api } from '@/lib/api';

export default async function SupportPointPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supportPoints } = await api.supportPoints();
  const supportPoint = supportPoints.find((sp) => sp.id === id);
  if (!supportPoint) notFound();
  const { employees } = await api.employees(supportPoint.id);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/" className="text-sm text-text-muted hover:text-text">
          ← Overview
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">{supportPoint.name}</h1>
        <p className="mt-1 text-sm text-text-muted">{supportPoint.address ?? 'No address'}</p>
      </div>

      <Card title={`Employees (${employees.length})`}>
        {employees.length === 0 ? (
          <p className="text-sm text-text-muted">No employees at this support point.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-text-muted">
              <tr>
                <th className="pb-2 font-medium">Registration</th>
                <th className="pb-2 font-medium">Name</th>
                <th className="pb-2 font-medium">Role</th>
                <th className="pb-2 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((e) => (
                <tr key={e.id} className="border-t border-border">
                  <td className="py-3 font-mono text-text-muted">{e.registration}</td>
                  <td className="py-3 font-medium">{e.name}</td>
                  <td className="py-3">{e.role ?? '—'}</td>
                  <td className="py-3 text-right">
                    <Badge tone={e.active ? 'success' : 'muted'}>{e.active ? 'Active' : 'Inactive'}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
