import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../database/database.service';

/** Key of the setup `pg_advisory_xact_lock`: two concurrent POST /setup run one after the other. */
export const SETUP_LOCK_KEY = 7_270_001;

export interface SetupState {
  required: boolean;
  needsCompany: boolean;
}

export interface NewFirstAdmin {
  name: string;
  email: string;
  passwordHash: string;
  companyName?: string;
  ip: string | null;
  tokenSource: 'env' | 'generated';
}

export type CreateFirstAdminResult =
  { ok: true; adminId: string; companyId: string } | { ok: false; reason: 'closed' | 'company_name_required' };

const STATE_SQL = `
  SELECT NOT EXISTS (SELECT 1 FROM admin_users) AND NOT EXISTS (SELECT 1 FROM admin_setup) AS required,
         NOT EXISTS (SELECT 1 FROM companies) AS needs_company`;

@Injectable()
export class SetupRepository {
  constructor(private readonly db: DatabaseService) {}

  async state(): Promise<SetupState> {
    const row = await this.db.one<{ required: boolean; needs_company: boolean }>(STATE_SQL);
    return { required: row!.required, needsCompany: row!.needs_company };
  }

  /**
   * In one transaction: advisory lock, re-check that setup is still open, pick the company (the oldest one, or
   * a new one named `companyName` when there is none), create the admin and write the `admin_setup` mark.
   * The fixed primary key of `admin_setup` is the last guard: a second insert fails with 23505.
   */
  createFirstAdmin(input: NewFirstAdmin): Promise<CreateFirstAdminResult> {
    return this.db.transaction(async (tx: PoolClient) => {
      await tx.query('SELECT pg_advisory_xact_lock($1)', [SETUP_LOCK_KEY]);
      const state = (await tx.query<{ required: boolean }>(STATE_SQL)).rows[0]!;
      if (!state.required) return { ok: false, reason: 'closed' } as const;

      let companyId = (await tx.query<{ id: string }>(`SELECT id FROM companies ORDER BY created_at, id LIMIT 1`))
        .rows[0]?.id;
      if (!companyId) {
        if (!input.companyName) return { ok: false, reason: 'company_name_required' } as const;
        companyId = (
          await tx.query<{ id: string }>(`INSERT INTO companies (name) VALUES ($1) RETURNING id`, [input.companyName])
        ).rows[0]!.id;
      }

      const adminId = (
        await tx.query<{ id: string }>(
          `INSERT INTO admin_users (company_id, name, email, password_hash) VALUES ($1, $2, $3, $4) RETURNING id`,
          [companyId, input.name, input.email, input.passwordHash],
        )
      ).rows[0]!.id;
      await tx.query(
        `INSERT INTO admin_setup (id, admin_user_id, admin_email, ip, token_source) VALUES (1, $1, $2, $3, $4)`,
        [adminId, input.email, input.ip, input.tokenSource],
      );
      return { ok: true, adminId, companyId } as const;
    });
  }
}
