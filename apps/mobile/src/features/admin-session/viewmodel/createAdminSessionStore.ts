// Admin session used only to set the phone up. The admin token lives in memory: it is never written
// to disk, so the phone keeps no admin credential once setup is over (or the app is closed).
// Viewmodel rule: no react-native / expo-router imports (enforced by the Jest `logic` project).
import type { Admin } from '@repo/api-contract';
import { create } from 'zustand';
import type { ApiClient } from '@/services/api/client';
import { errorMessage } from '@/services/api/errors';

export interface AdminSessionState {
  token: string | null;
  admin: Admin | null;
  busy: boolean;
  error: string | null;
  login(email: string, password: string): Promise<void>;
  logout(): void;
}

export function createAdminSessionStore(deps: { api: Pick<ApiClient, 'login'> }) {
  return create<AdminSessionState>()((set, get) => ({
    token: null,
    admin: null,
    busy: false,
    error: null,

    async login(email, password) {
      if (get().busy) return;
      if (!email.trim() || !password) {
        set({ error: 'Enter the admin email and password.' });
        return;
      }
      set({ busy: true, error: null });
      try {
        const res = await deps.api.login({ email: email.trim().toLowerCase(), password });
        set({ token: res.accessToken, admin: res.admin, busy: false });
      } catch (err) {
        set({ busy: false, error: errorMessage(err) });
      }
    },

    logout() {
      set({ token: null, admin: null, busy: false, error: null });
    },
  }));
}

export type AdminSessionStore = ReturnType<typeof createAdminSessionStore>;
