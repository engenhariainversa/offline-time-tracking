import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Admin } from '@repo/api-contract';
import type { AdminRequest } from './admin-auth.guard';

/** The admin authenticated by AdminAuthGuard. */
export const CurrentAdmin = createParamDecorator((_: unknown, ctx: ExecutionContext): Admin => {
  return ctx.switchToHttp().getRequest<AdminRequest>().admin;
});
