/** Default device name shown to admins, e.g. "Pixel 8 · North Base". */
export function defaultDeviceName(model: string | null | undefined, supportPointName: string): string {
  const base = model?.trim() || 'Phone';
  return `${base} · ${supportPointName}`.slice(0, 100);
}
