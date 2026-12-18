import type { TimeEntryFlag } from '@repo/api-contract';

export const SKEW_LIMIT_MS = 5 * 60_000;
export const FUTURE_LIMIT_MS = 5 * 60_000;
export const REWIND_LIMIT_MS = 60_000;
export const REGISTRATION_SLACK_MS = 5 * 60_000;

export interface FlagInput {
  receivedAt: Date;
  skewMs: number;
  pairedAt: Date | null;
  /** The device's latest stored entry (highest sequence), if any. */
  lastStored: { recordedAt: Date; sequence: number } | null;
  /** In upload order; `currentCode` null when the employee is unknown (the entry will be rejected anyway). */
  entries: { recordedAt: Date; sequence: number; typedCode: number; currentCode: number | null }[];
}

/** Flags per entry, same order as `entries`. Never decides acceptance: clocks are reported, not judged. */
export function computeFlags(input: FlagInput): TimeEntryFlag[][] {
  const flags = input.entries.map(() => new Set<TimeEntryFlag>());
  const skewed = Math.abs(input.skewMs) > SKEW_LIMIT_MS;
  input.entries.forEach((e, i) => {
    const f = flags[i]!;
    if (skewed) f.add('clock_skew');
    if (e.recordedAt.getTime() > input.receivedAt.getTime() + FUTURE_LIMIT_MS) f.add('future');
    if (input.pairedAt && e.recordedAt.getTime() < input.pairedAt.getTime() - REGISTRATION_SLACK_MS)
      f.add('before_registration');
    if (e.currentCode !== null && e.currentCode !== e.typedCode) f.add('code_changed');
  });
  // Rewind: walk entries by sequence; the previous one is the last stored entry when its sequence is lower.
  const order = input.entries.map((e, i) => ({ e, i })).sort((a, b) => a.e.sequence - b.e.sequence);
  let prev = input.lastStored;
  for (const { e, i } of order) {
    if (prev && e.sequence > prev.sequence && e.recordedAt.getTime() < prev.recordedAt.getTime() - REWIND_LIMIT_MS) {
      flags[i]!.add('clock_rewind');
    }
    prev = { recordedAt: e.recordedAt, sequence: e.sequence };
  }
  return flags.map((s) => [...s]);
}
