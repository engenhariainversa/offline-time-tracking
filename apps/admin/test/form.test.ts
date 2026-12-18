import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ApiError } from '../src/lib/api-error';
import { fieldErrorsFrom, stateFromApiError } from '../src/lib/form';

describe('form helpers', () => {
  it('maps zod issues to the first message per field', () => {
    const schema = z.object({ name: z.string().min(1), code: z.number().max(9999), ok: z.string() });
    const r = schema.safeParse({ name: '', code: 10000, ok: 'x' });
    expect(r.success).toBe(false);
    expect(Object.keys(fieldErrorsFrom(r.error!)).sort()).toEqual(['code', 'name']);
  });

  it('puts a known API code under its field and anything else in the form error', () => {
    const map = { EMPLOYEE_CODE_TAKEN: 'code' };
    expect(stateFromApiError(new ApiError(409, 'EMPLOYEE_CODE_TAKEN', 'Taken.'), map)).toEqual({
      ok: false,
      error: null,
      fields: { code: 'Taken.' },
    });
    expect(stateFromApiError(new ApiError(503, 'API_UNREACHABLE', 'Down.'), map)).toEqual({
      ok: false,
      error: 'Down.',
      fields: {},
    });
  });
});
