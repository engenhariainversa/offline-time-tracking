import { HttpException } from '@nestjs/common';
import { ERROR_CODES } from '@repo/api-contract';

type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

/** An HTTP error with a stable `code`; the exception filter turns it into `{ code, error }`. */
export class ApiException extends HttpException {
  constructor(
    status: number,
    readonly code: ErrorCode,
    message: string,
  ) {
    super({ code, error: message }, status);
  }
}

export const unauthorized = (message = 'Authentication required.') => new ApiException(401, 'UNAUTHORIZED', message);
export const notFound = (message = 'Not found.') => new ApiException(404, 'NOT_FOUND', message);
export const badRequest = (message: string) => new ApiException(400, 'BAD_REQUEST', message);
