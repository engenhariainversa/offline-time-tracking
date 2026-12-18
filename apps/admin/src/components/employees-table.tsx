import type { Employee } from '@repo/api-contract';
import { Users } from 'lucide-react';
import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@repo/ui/components/table';
import { EmptyState } from './empty-state';
import { StatusBadge } from './status-badge';

/** Code is shown with 4 digits, as the employee types it on the phone keypad. */
export const formatCode = (code: number) => String(code).padStart(4, '0');

export function EmployeesTable({
  employees,
  pointName,
  emptyTitle = 'No employees yet',
}: {
  employees: Employee[];
  /** When given, adds a "Home point" column. */
  pointName?: Map<string, string>;
  emptyTitle?: string;
}) {
  if (employees.length === 0) {
    return (
      <EmptyState icon={Users} title={emptyTitle}>
        Add an employee with a punch code; the phones download the list on their next sync.
      </EmptyState>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Code</TableHead>
          <TableHead>Name</TableHead>
          <TableHead>Registration</TableHead>
          <TableHead>Role</TableHead>
          {pointName ? <TableHead>Home point</TableHead> : null}
          <TableHead>Status</TableHead>
          <TableHead className="text-right">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {employees.map((e) => (
          <TableRow key={e.id}>
            <TableCell className="font-mono tabular-nums">{formatCode(e.code)}</TableCell>
            <TableCell className="font-medium">{e.name}</TableCell>
            <TableCell className="font-mono text-muted-foreground">{e.registration}</TableCell>
            <TableCell>{e.role ?? '—'}</TableCell>
            {pointName ? <TableCell>{pointName.get(e.supportPointId) ?? '—'}</TableCell> : null}
            <TableCell>
              <StatusBadge active={e.active} />
            </TableCell>
            <TableCell className="text-right">
              <Link href={`/employees/${e.id}/edit`} className="text-primary-ink hover:underline">
                Edit
              </Link>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
