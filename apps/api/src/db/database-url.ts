/** DATABASE_URL is required everywhere; failing early beats connecting to an unexpected default. */
export function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set (see .env.example).');
  return url;
}
