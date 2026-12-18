import { describe, expect, it } from 'vitest';
import { formatInZone, formatSkew } from '../src/lib/time';

describe('formatInZone', () => {
  it("shows the instant in the point's zone with its abbreviation", () => {
    expect(formatInZone('2026-12-18T11:00:00Z', 'America/Sao_Paulo')).toBe('18 Dec 2026, 08:00 GMT-3');
    expect(formatInZone('2026-12-18T11:00:00Z', 'America/Manaus')).toBe('18 Dec 2026, 07:00 GMT-4');
  });

  it('falls back to UTC for an unknown zone', () => {
    expect(formatInZone('2026-12-18T11:00:00Z', 'Mars/Olympus')).toBe('18 Dec 2026, 11:00 UTC');
  });
});

describe('formatSkew', () => {
  it('reads as ahead/behind and hides noise under 5 s', () => {
    expect(formatSkew(1200)).toBe('in sync');
    expect(formatSkew(12 * 60_000)).toBe('12 min behind');
    expect(formatSkew(-90_000)).toBe('1 min 30 s ahead');
  });
});
