'use server';

import { createSupportPointBody, updateSupportPointBody } from '@repo/api-contract';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api } from '@/lib/api';
import { fieldErrorsFrom, stateFromApiError, valuesOf, type FormState } from '@/lib/form';

export async function saveSupportPointAction(id: string | null, prev: FormState, form: FormData): Promise<FormState> {
  const state = await save(id, prev, form);
  return { ...state, values: valuesOf(form) };
}

async function save(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const raw = {
    name: String(form.get('name') ?? ''),
    address: String(form.get('address') ?? '').trim() || null,
    timeZone: String(form.get('timeZone') ?? ''),
    ...(id ? { active: form.get('active') === 'on' } : {}),
  };
  let savedId: string;
  try {
    if (id) {
      const parsed = updateSupportPointBody.safeParse(raw);
      if (!parsed.success) return { ok: false, error: null, fields: fieldErrorsFrom(parsed.error) };
      savedId = (await api.updateSupportPoint(id, parsed.data)).supportPoint.id;
    } else {
      const parsed = createSupportPointBody.safeParse(raw);
      if (!parsed.success) return { ok: false, error: null, fields: fieldErrorsFrom(parsed.error) };
      savedId = (await api.createSupportPoint(parsed.data)).supportPoint.id;
    }
  } catch (err) {
    return stateFromApiError(err, { SUPPORT_POINT_NAME_TAKEN: 'name' });
  }
  revalidatePath('/support-points');
  redirect(`/support-points/${savedId}`);
}
