import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { ErrorBody } from '@repo/api-contract';
import type { Response } from 'express';
import { ApiException } from './api-exception';

const CODE_BY_STATUS: Record<number, string> = { 400: 'BAD_REQUEST', 401: 'UNAUTHORIZED', 404: 'NOT_FOUND' };

/** Every error leaves the API as `{ code, error }` (see errorBody in @repo/api-contract). */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let status = 500;
    let body: ErrorBody = { code: 'INTERNAL', error: 'Unexpected server error.' };

    if (exception instanceof ApiException) {
      status = exception.getStatus();
      body = exception.getResponse() as ErrorBody;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      body = { code: CODE_BY_STATUS[status] ?? `HTTP_${status}`, error: exception.message };
    } else {
      this.logger.error(exception instanceof Error ? (exception.stack ?? exception.message) : String(exception));
    }
    res.status(status).json(body);
  }
}
