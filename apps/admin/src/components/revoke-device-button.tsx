'use client';

import { useTransition } from 'react';
import { Button } from '@repo/ui/components/button';
import { revokeDeviceAction } from '@/app/(shell)/devices/actions';

export function RevokeDeviceButton({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="destructive"
      disabled={pending}
      onClick={() => {
        if (
          window.confirm(
            `Revoke ${name}? The phone stops uploading immediately. Entries still on it upload after it is registered again.`,
          )
        ) {
          start(() => revokeDeviceAction(id));
        }
      }}
    >
      {pending ? 'Revoking…' : 'Revoke'}
    </Button>
  );
}
