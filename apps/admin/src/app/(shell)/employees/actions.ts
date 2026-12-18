'use server';

import { createEmployeeBody, updateEmployeeBody } from '@repo/api-contract';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api } from '@/lib/api';
import { fieldErrorsFrom, stateFromApiError, valuesOf, type FormState } from '@/lib/form';

export async function saveEmployeeAction(id: string | null, prev: FormState, form: FormData): Promise<FormState> {
  const state = await save(id, prev, form);
  return { ...state, values: valuesOf(form) };
}

async function save(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const codeText = String(form.get('code') ?? '').trim();
  const raw = {
    name: String(form.get('name') ?? ''),
    code: /^\d{1,4}$/.test(codeText) ? Number(codeText) : NaN,
    registration: String(form.get('registration') ?? ''),
    role: String(form.get('role') ?? '').trim() || null,
    supportPointId: String(form.get('supportPointId') ?? ''),
    ...(id ? { active: form.get('active') === 'on' } : {}),
  };
  if (Number.isNaN(raw.code)) return { ok: false, error: null, fields: { code: 'Use a number from 0 to 9999.' } };
  try {
    if (id) {
      const parsed = updateEmployeeBody.safeParse(raw);
      if (!parsed.success) return { ok: false, error: null, fields: fieldErrorsFrom(parsed.error) };
      await api.updateEmployee(id, parsed.data);
    } else {
      const parsed = createEmployeeBody.safeParse(raw);
      if (!parsed.success) return { ok: false, error: null, fields: fieldErrorsFrom(parsed.error) };
      await api.createEmployee(parsed.data);
    }
  } catch (err) {
    return stateFromApiError(err, { EMPLOYEE_CODE_TAKEN: 'code', EMPLOYEE_REGISTRATION_TAKEN: 'registration' });
  }
  revalidatePath('/employees');
  redirect('/employees');
}
