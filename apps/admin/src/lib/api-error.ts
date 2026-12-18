/** Error from the API as `{ code, error }`; no `server-only`, so tests and client components can import it. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
