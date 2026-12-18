import { Injectable } from '@nestjs/common';
import type { Admin } from '@repo/api-contract';
import { DatabaseService } from '../database/database.service';

interface AdminRow {
  id: string;
  company_id: string;
  name: string;
  email: string;
  password_hash: string;
  active: boolean;
}

const toAdmin = (r: AdminRow): Admin => ({ id: r.id, name: r.name, email: r.email, companyId: r.company_id });

@Injectable()
export class AdminUsersRepository {
  constructor(private readonly db: DatabaseService) {}

  async findByEmailWithHash(email: string): Promise<{ admin: Admin; passwordHash: string; active: boolean } | null> {
    const row = await this.db.one<AdminRow>(
      `SELECT id, company_id, name, email, password_hash, active FROM admin_users WHERE lower(email) = lower($1)`,
      [email],
    );
    return row ? { admin: toAdmin(row), passwordHash: row.password_hash, active: row.active } : null;
  }

  async findActiveById(id: string): Promise<Admin | null> {
    const row = await this.db.one<AdminRow>(
      `SELECT id, company_id, name, email, password_hash, active FROM admin_users WHERE id = $1 AND active`,
      [id],
    );
    return row ? toAdmin(row) : null;
  }

  async touchLastLogin(id: string): Promise<void> {
    await this.db.query(`UPDATE admin_users SET last_login_at = now() WHERE id = $1`, [id]);
  }
}
