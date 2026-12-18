'use client';

import type { SupportPoint } from '@repo/api-contract';
import { useActionState } from 'react';
import { Button } from '@repo/ui/components/button';
import { Input } from '@repo/ui/components/input';
import { saveSupportPointAction } from '@/app/(shell)/support-points/actions';
import { initialFormState } from '@/lib/form';
import { COMMON_TIME_ZONES } from '@/lib/time';
import { FormError, FormField, NativeSelect } from './form-field';

export function SupportPointForm({ supportPoint }: { supportPoint: SupportPoint | null }) {
  const [state, action, pending] = useActionState(
    saveSupportPointAction.bind(null, supportPoint?.id ?? null),
    initialFormState,
  );
  const v = state.values;
  const zone = v?.timeZone ?? supportPoint?.timeZone ?? COMMON_TIME_ZONES[0];
  const zones: string[] = COMMON_TIME_ZONES.includes(zone as (typeof COMMON_TIME_ZONES)[number])
    ? [...COMMON_TIME_ZONES]
    : [zone, ...COMMON_TIME_ZONES];
  return (
    <form action={action} className="flex max-w-lg flex-col gap-4 py-3">
      <FormField id="name" label="Name" error={state.fields.name}>
        <Input id="name" name="name" required maxLength={120} defaultValue={v?.name ?? supportPoint?.name ?? ''} />
      </FormField>
      <FormField id="address" label="Address" error={state.fields.address}>
        <Input id="address" name="address" maxLength={300} defaultValue={v?.address ?? supportPoint?.address ?? ''} />
      </FormField>
      <FormField id="timeZone" label="Time zone" error={state.fields.timeZone}>
        <NativeSelect id="timeZone" name="timeZone" defaultValue={zone}>
          {zones.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      {supportPoint ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="active"
            defaultChecked={v ? v.active === 'on' : supportPoint.active}
            className="size-4"
          />
          Active
        </label>
      ) : null}
      <FormError error={state.error} />
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? 'Saving…' : 'Save'}
      </Button>
    </form>
  );
}
