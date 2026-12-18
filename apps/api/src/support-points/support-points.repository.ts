import { Injectable } from '@nestjs/common';
import type { SupportPoint } from '@repo/api-contract';
import { DatabaseService } from '../database/database.service';

interface SupportPointRow {
  id: string;
  company_id: string;
  name: string;
  address: string | null;
  active: boolean;
  employee_count: number;
}

const SELECT = `
  SELECT sp.id, sp.company_id, sp.name, sp.address, sp.active,
         (SELECT count(*)::int FROM employees e WHERE e.support_point_id = sp.id AND e.active) AS employee_count
  FROM support_points sp`;

const toSupportPoint = (r: SupportPointRow): SupportPoint => ({
  id: r.id,
  companyId: r.company_id,
  name: r.name,
  address: r.address,
  active: r.active,
  employeeCount: r.employee_count,
});

@Injectable()
export class SupportPointsRepository {
  constructor(private readonly db: DatabaseService) {}

  async listByCompany(companyId: string): Promise<SupportPoint[]> {
    const rows = await this.db.query<SupportPointRow>(`${SELECT} WHERE sp.company_id = $1 ORDER BY sp.name`, [
      companyId,
    ]);
    return rows.map(toSupportPoint);
  }

  async findInCompany(id: string, companyId: string): Promise<SupportPoint | null> {
    const row = await this.db.one<SupportPointRow>(`${SELECT} WHERE sp.id = $1 AND sp.company_id = $2`, [
      id,
      companyId,
    ]);
    return row ? toSupportPoint(row) : null;
  }

  async findById(id: string): Promise<SupportPoint | null> {
    const row = await this.db.one<SupportPointRow>(`${SELECT} WHERE sp.id = $1`, [id]);
    return row ? toSupportPoint(row) : null;
  }
}
