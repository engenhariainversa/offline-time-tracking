import type { ZodError } from 'zod';
import { ApiError } from './api-error';

export interface FormState {
  ok: boolean;
  /** Message for the whole form (API down, unexpected error). */
  error: string | null;
  /** First message per field name. */
  fields: Record<string, string>;
  /** What was submitted, so a failed submit keeps the inputs (React resets the form after an action). */
  values?: Record<string, string>;
}

/** Text values of a submitted form (checkboxes as 'on' or absent). */
export function valuesOf(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === 'string' && !k.startsWith('$')) out[k] = v;
  return out;
}

export const initialFormState: FormState = { ok: false, error: null, fields: {} };

export function fieldErrorsFrom(error: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? '_');
    out[key] ??= issue.message;
  }
  return out;
}

/** API error → form state; codes in `fieldByCode` land under that field (e.g. EMPLOYEE_CODE_TAKEN → code). */
export function stateFromApiError(err: unknown, fieldByCode: Record<string, string>): FormState {
  if (err instanceof ApiError) {
    const field = fieldByCode[err.code];
    return field
      ? { ok: false, error: null, fields: { [field]: err.message } }
      : { ok: false, error: err.message, fields: {} };
  }
  return { ok: false, error: 'Something went wrong. Try again.', fields: {} };
}
