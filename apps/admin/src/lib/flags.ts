import type { TimeEntryFlag } from '@repo/api-contract';

export const FLAG_LABELS: Record<TimeEntryFlag, { label: string; hint: string }> = {
  clock_skew: {
    label: 'Clock off',
    hint: "The phone's clock was more than 5 minutes off the server's when it uploaded.",
  },
  future: { label: 'Future time', hint: 'Recorded more than 5 minutes after the server received it.' },
  clock_rewind: { label: 'Clock went back', hint: 'Recorded earlier than the punch before it on this phone.' },
  before_registration: { label: 'Before registration', hint: 'Recorded before this phone was registered.' },
  code_changed: { label: 'Code changed', hint: "The employee's code changed after this punch was made offline." },
};
