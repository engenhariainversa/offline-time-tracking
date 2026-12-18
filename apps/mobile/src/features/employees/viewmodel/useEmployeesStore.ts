import { api } from '@/services/api';
import { mmkvStateStorage } from '@/services/storage';
import { vault } from '@/services/vault';
import { createEmployeesStore } from './createEmployeesStore';

export const useEmployeesStore = createEmployeesStore({
  api,
  getDeviceToken: () => vault.get('device.token'),
  storage: mmkvStateStorage,
});
