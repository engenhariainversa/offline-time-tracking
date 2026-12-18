import type { Employee } from '@repo/api-contract';
import { backspace, indexByCode, parseCode, pressDigit } from './keypad';
import { localIso } from './local-time';

it('caps at 4 digits and parses as an integer', () => {
  expect(['1', '2', '3', '4', '5'].reduce(pressDigit, '')).toBe('1234');
  expect(backspace('12')).toBe('1');
  expect(parseCode('0042')).toBe(42);
  expect(parseCode('')).toBeNull();
});

it('indexes active employees by code', () => {
  const map = indexByCode([
    { id: 'a', code: 7, active: true } as Employee,
    { id: 'b', code: 8, active: false } as Employee,
  ]);
  expect(map.get(7)?.id).toBe('a');
  expect(map.get(8)).toBeUndefined();
});

it('formats a local ISO time whose instant matches the date', () => {
  const d = new Date('2026-12-18T11:01:00.000Z');
  const { iso, offsetMinutes } = localIso(d);
  expect(new Date(iso).getTime()).toBe(d.getTime());
  expect(offsetMinutes).toBe(-d.getTimezoneOffset());
  expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{2}:\d{2}$/);
});
