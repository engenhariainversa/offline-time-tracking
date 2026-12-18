import type { Employee } from '@repo/api-contract';
import { filterEmployees } from './filter-employees';

const base = { supportPointId: 'sp', role: null, active: true };
const list: Employee[] = [
  { ...base, id: '1', name: 'João Pereira', code: 3003, registration: '3003' },
  { ...base, id: '2', name: 'Ana Souza', code: 1001, registration: '1001' },
];

test('empty query returns everyone', () => {
  expect(filterEmployees(list, '  ')).toHaveLength(2);
});

test('matches names ignoring case and accents', () => {
  expect(filterEmployees(list, 'joao').map((e) => e.id)).toEqual(['1']);
});

test('matches registration numbers', () => {
  expect(filterEmployees(list, '100').map((e) => e.id)).toEqual(['2']);
});
