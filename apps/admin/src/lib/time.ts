/** Zones offered in the support point form. */
export const COMMON_TIME_ZONES = [
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Cuiaba',
  'America/Belem',
  'America/Fortaleza',
  'America/Recife',
  'America/Porto_Velho',
  'America/Rio_Branco',
  'America/Noronha',
] as const;

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string) {
  let f = formatters.get(timeZone);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone,
        timeZoneName: 'short',
      });
    } catch {
      return formatter('UTC');
    }
    formatters.set(timeZone, f);
  }
  return f;
}

/** `18 Dec 2026, 08:00 GMT-3`: an instant in the support point's zone (spec §8). */
export function formatInZone(iso: string, timeZone: string): string {
  return formatter(timeZone).format(new Date(iso));
}

/** Clock offset between phone and server; under 5 s is network noise. Positive = phone behind. */
export function formatSkew(ms: number): string {
  const abs = Math.abs(ms);
  if (abs < 5000) return 'in sync';
  const min = Math.floor(abs / 60_000);
  const s = Math.round((abs % 60_000) / 1000);
  const text = min ? (s ? `${min} min ${s} s` : `${min} min`) : `${s} s`;
  return `${text} ${ms > 0 ? 'behind' : 'ahead'}`;
}
