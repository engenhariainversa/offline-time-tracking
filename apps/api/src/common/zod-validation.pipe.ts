import { PipeTransform } from '@nestjs/common';
import type { ZodTypeAny, z } from 'zod';
import { badRequest } from './api-exception';

/** Validates a body or query against a schema from @repo/api-contract: `@Body(new ZodValidationPipe(schema))`. */
export class ZodValidationPipe<S extends ZodTypeAny> implements PipeTransform<unknown, z.infer<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.infer<S> {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const where = issue?.path.length ? `${issue.path.join('.')}: ` : '';
      throw badRequest(`${where}${issue?.message ?? 'Invalid request.'}`);
    }
    return parsed.data;
  }
}
