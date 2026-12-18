import { api } from '@/services/api';
import { createAdminSessionStore } from './createAdminSessionStore';

export const useAdminSessionStore = createAdminSessionStore({ api });
