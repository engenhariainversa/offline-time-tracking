import { TIME_ENTRY_FLAGS } from '@repo/api-contract';
import { describe, expect, it } from 'vitest';
import { FLAG_LABELS } from '../src/lib/flags';

describe('FLAG_LABELS', () => {
  it('has a label and hint for every flag the API can send', () => {
    for (const f of TIME_ENTRY_FLAGS) {
      expect(FLAG_LABELS[f].label).toBeTruthy();
      expect(FLAG_LABELS[f].hint).toBeTruthy();
    }
  });
});
