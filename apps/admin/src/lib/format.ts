const formatter = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });

/** Dates are shown in UTC until companies get a configured time zone. */
export const formatDateTime = (iso: string) => `${formatter.format(new Date(iso))} UTC`;
