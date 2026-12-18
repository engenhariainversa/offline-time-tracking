'use client';

import type { Employee, SupportPoint } from '@repo/api-contract';
import { useActionState } from 'react';
import { Button } from '@repo/ui/components/button';
import { Input } from '@repo/ui/components/input';
import { saveEmployeeAction } from '@/app/(shell)/employees/actions';
import { initialFormState } from '@/lib/form';
import { FormError, FormField, NativeSelect } from './form-field';

export function EmployeeForm({
  employee,
  suggestedCode,
  supportPoints,
}: {
  employee: Employee | null;
  /** Lowest free code (new employee only); null when all 10 000 are taken. */
  suggestedCode?: number | null;
  supportPoints: SupportPoint[];
}) {
  const [state, action, pending] = useActionState(
    saveEmployeeAction.bind(null, employee?.id ?? null),
    initialFormState,
  );
  const v = state.values;
  const codeHint = employee
    ? 'The number the employee types on the phone (0 to 9999).'
    : suggestedCode == null
      ? 'All 10 000 codes are in use.'
      : `Lowest free code: ${suggestedCode}.`;
  return (
    <form action={action} className="flex max-w-lg flex-col gap-4 py-3">
      <FormField id="name" label="Name" error={state.fields.name}>
        <Input id="name" name="name" required maxLength={120} defaultValue={v?.name ?? employee?.name ?? ''} />
      </FormField>
      <FormField id="code" label="Punch code" error={state.fields.code} hint={codeHint}>
        <Input
          id="code"
          name="code"
          required
          inputMode="numeric"
          pattern="\d{1,4}"
          maxLength={4}
          className="font-mono"
          defaultValue={v?.code ?? (employee ? String(employee.code) : (suggestedCode ?? ''))}
        />
      </FormField>
      <FormField id="registration" label="Registration" error={state.fields.registration}>
        <Input
          id="registration"
          name="registration"
          required
          maxLength={40}
          defaultValue={v?.registration ?? employee?.registration ?? ''}
        />
      </FormField>
      <FormField id="role" label="Role" error={state.fields.role}>
        <Input id="role" name="role" maxLength={80} defaultValue={v?.role ?? employee?.role ?? ''} />
      </FormField>
      <FormField id="supportPointId" label="Home support point" error={state.fields.supportPointId}>
        <NativeSelect
          id="supportPointId"
          name="supportPointId"
          required
          defaultValue={v?.supportPointId ?? employee?.supportPointId ?? supportPoints[0]?.id ?? ''}
        >
          {supportPoints.map((sp) => (
            <option key={sp.id} value={sp.id}>
              {sp.name}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      {employee ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="active"
            defaultChecked={v ? v.active === 'on' : employee.active}
            className="size-4"
          />
          Active (an inactive employee frees the code and cannot punch)
        </label>
      ) : null}
      <FormError error={state.error} />
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? 'Saving…' : 'Save'}
      </Button>
    </form>
  );
}
