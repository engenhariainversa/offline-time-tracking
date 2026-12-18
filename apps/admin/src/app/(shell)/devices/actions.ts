'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/api';

/** Revoke: the phone's token stops working at once; entries still on it upload after it is registered again. */
export async function revokeDeviceAction(id: string): Promise<void> {
  await api.revokeDevice(id);
  revalidatePath('/devices');
  revalidatePath(`/devices/${id}`);
}
