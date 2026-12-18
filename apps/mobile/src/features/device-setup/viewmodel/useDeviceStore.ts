import { api } from '@/services/api';
import { mmkvStateStorage } from '@/services/storage';
import { vault } from '@/services/vault';
import { useEmployeesStore } from '@/features/employees/viewmodel/useEmployeesStore';
import { createDeviceStore } from './createDeviceStore';

export const useDeviceStore = createDeviceStore({
  api,
  vault,
  storage: mmkvStateStorage,
  // Function dependency (not a store import at module scope) keeps the require graph acyclic.
  onAssigned: () => useEmployeesStore.getState().download(),
});
