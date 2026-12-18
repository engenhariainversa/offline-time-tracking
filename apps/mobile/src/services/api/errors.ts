import { errorBody } from '@repo/api-contract';

/** Any non-2xx response, or no response at all (`status` 0, code NETWORK). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get isNetwork(): boolean {
    return this.status === 0;
  }

  /** Never throws: a body outside the contract (captive portal, proxy error page) becomes HTTP_<status>. */
  static fromResponse(status: number, text: string): ApiError {
    try {
      const parsed = errorBody.safeParse(JSON.parse(text));
      if (parsed.success) return new ApiError(status, parsed.data.code, parsed.data.error);
    } catch {
      // falls through to the generic error
    }
    return new ApiError(status, `HTTP_${status}`, `Server error (${status}).`);
  }

  static network(): ApiError {
    return new ApiError(0, 'NETWORK', 'No connection to the server.');
  }
}

/** User-facing message for anything a store catches. */
export const errorMessage = (err: unknown) => (err instanceof ApiError ? err.message : 'Something went wrong.');
