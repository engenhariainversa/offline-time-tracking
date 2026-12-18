import type { Employee } from '@repo/api-contract';

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Case- and accent-insensitive search by name or registration number. */
export function filterEmployees(employees: Employee[], query: string): Employee[] {
  const q = normalize(query);
  if (!q) return employees;
  return employees.filter((e) => normalize(e.name).includes(q) || e.registration.includes(q));
}
