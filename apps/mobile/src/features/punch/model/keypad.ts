import type { Employee } from '@repo/api-contract';

export const MAX_DIGITS = 4;
/** A second punch of the same employee within this window is ignored (double tap). */
export const REPEAT_WINDOW_MS = 60_000;
export const CONFIRMATION_MS = 4_000;
export const pressDigit = (current: string, d: string) =>
  /^\d$/.test(d) && current.length < MAX_DIGITS ? current + d : current;
export const backspace = (current: string) => current.slice(0, -1);
/** '0042' → 42; '' → null. Codes are integers: 0042 and 42 are the same employee. */
export const parseCode = (input: string) => (/^\d{1,4}$/.test(input) ? Number(input) : null);
export const indexByCode = (employees: Employee[]) =>
  new Map(employees.filter((e) => e.active && typeof e.code === 'number').map((e) => [e.code, e]));
