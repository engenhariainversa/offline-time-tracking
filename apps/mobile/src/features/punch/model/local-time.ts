const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, '0');

/** Wall-clock ISO 8601 with the phone's UTC offset, e.g. 2026-12-18T08:01:00.000-03:00. */
export function localIso(date: Date): { iso: string; offsetMinutes: number } {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const iso =
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}` +
    `${sign}${pad(Math.trunc(offsetMinutes / 60))}:${pad(offsetMinutes % 60)}`;
  return { iso, offsetMinutes };
}
