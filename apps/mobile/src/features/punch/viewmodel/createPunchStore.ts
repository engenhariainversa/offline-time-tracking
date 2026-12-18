// The keypad viewmodel. Works fully offline: the code is looked up in the employees downloaded to
// MMKV, and the entry is in SQLite BEFORE the screen confirms it (spec §7.3).
import type { Employee } from '@repo/api-contract';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { TimeEntriesRepository } from '@/features/time-entries/model/time-entries-repository';
import { backspace, indexByCode, parseCode, pressDigit, REPEAT_WINDOW_MS } from '../model/keypad';
import { localIso } from '../model/local-time';

export type PunchOutcome =
  | { kind: 'recorded'; entryId: string; employeeName: string; recordedAt: string }
  | { kind: 'repeat'; employeeName: string; recordedAt: string }
  | { kind: 'unknown'; code: number };

export interface PunchState {
  input: string;
  /** Employee matching the typed code (shown so the person can confirm before punching). */
  match: Employee | null;
  outcome: PunchOutcome | null;
  busy: boolean;
  press(d: string): void;
  erase(): void;
  submit(): Promise<void>;
  undo(): Promise<void>;
  dismiss(): void;
}

export interface PunchDeps {
  repo: Pick<TimeEntriesRepository, 'insert' | 'lastForEmployee' | 'undo'>;
  getEmployees: () => Employee[];
  getAssignment: () => { deviceId: string; supportPointId: string } | null;
  onRecorded: () => void;
  now: () => Date;
  uuid: () => string;
}

export function createPunchStore(deps: PunchDeps): StoreApi<PunchState> {
  const lookup = (input: string) => {
    const code = parseCode(input);
    return code === null ? null : (indexByCode(deps.getEmployees()).get(code) ?? null);
  };

  return createStore<PunchState>()((set, get) => ({
    input: '',
    match: null,
    outcome: null,
    busy: false,
    press: (d) => {
      const input = pressDigit(get().input, d);
      set({ input, match: lookup(input), outcome: null });
    },
    erase: () => {
      const input = backspace(get().input);
      set({ input, match: lookup(input) });
    },
    dismiss: () => set({ outcome: null }),

    async submit() {
      const code = parseCode(get().input);
      const assignment = deps.getAssignment();
      if (code === null || get().busy || !assignment) return;
      set({ busy: true });
      try {
        const employee = indexByCode(deps.getEmployees()).get(code);
        if (!employee) {
          set({ input: '', match: null, outcome: { kind: 'unknown', code } });
          return;
        }
        const now = deps.now();
        const last = await deps.repo.lastForEmployee(employee.id, now.getTime() - REPEAT_WINDOW_MS);
        if (last) {
          set({
            input: '',
            match: null,
            outcome: { kind: 'repeat', employeeName: employee.name, recordedAt: last.recordedAt },
          });
          return;
        }
        const { iso, offsetMinutes } = localIso(now);
        const entry = await deps.repo.insert({
          id: deps.uuid(),
          employeeId: employee.id,
          employeeCode: employee.code,
          employeeName: employee.name,
          supportPointId: assignment.supportPointId,
          deviceId: assignment.deviceId,
          recordedAt: iso,
          recordedAtMs: now.getTime(),
          tzOffsetMinutes: offsetMinutes,
        });
        set({
          input: '',
          match: null,
          outcome: { kind: 'recorded', entryId: entry.id, employeeName: employee.name, recordedAt: iso },
        });
        deps.onRecorded();
      } finally {
        set({ busy: false });
      }
    },

    async undo() {
      const o = get().outcome;
      if (o?.kind !== 'recorded') return;
      await deps.repo.undo(o.entryId);
      set({ outcome: null });
      deps.onRecorded();
    },
  }));
}
