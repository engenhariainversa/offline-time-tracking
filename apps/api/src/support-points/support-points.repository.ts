import { Injectable } from '@nestjs/common';
import type { CreateSupportPointBody, SupportPoint, UpdateSupportPointBody } from '@repo/api-contract';
import { ApiException } from '../common/api-exception';
import { isUniqueViolation } from '../common/pg-errors';
import { DatabaseService } from '../database/database.service';

interface SupportPointRow {
  id: string;
  company_id: string;
  name: string;
  address: string | null;
  time_zone: string;
  active: boolean;
  employee_count: number;
}

const SELECT = `
  SELECT sp.id, sp.company_id, sp.name, sp.address, sp.time_zone, sp.active,
         (SELECT count(*)::int FROM employees e WHERE e.support_point_id = sp.id AND e.active) AS employee_count
  FROM support_points sp`;

const toSupportPoint = (r: SupportPointRow): SupportPoint => ({
  id: r.id,
  companyId: r.company_id,
  name: r.name,
  address: r.address,
  timeZone: r.time_zone,
  active: r.active,
  employeeCount: r.employee_count,
});

const nameTaken = () =>
  new ApiException(409, 'SUPPORT_POINT_NAME_TAKEN', 'Another support point of the company already has this name.');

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

  async create(companyId: string, body: CreateSupportPointBody): Promise<SupportPoint> {
    try {
      const row = await this.db.one<{ id: string }>(
        `INSERT INTO support_points (company_id, name, address, time_zone) VALUES ($1, $2, $3, $4) RETURNING id`,
        [companyId, body.name, body.address ?? null, body.timeZone],
      );
      return (await this.findById(row!.id))!;
    } catch (err) {
      if (isUniqueViolation(err, 'support_points_company_id_name_key')) throw nameTaken();
      throw err;
    }
  }

  /** Updates only the fields present in `body`; null when the point is not in the company. */
  async update(id: string, companyId: string, body: UpdateSupportPointBody): Promise<SupportPoint | null> {
    try {
      const row = await this.db.one<{ id: string }>(
        `UPDATE support_points SET
           name = COALESCE($3, name),
           address = CASE WHEN $4::boolean THEN $5 ELSE address END,
           time_zone = COALESCE($6, time_zone),
           active = COALESCE($7, active),
           updated_at = now()
         WHERE id = $1 AND company_id = $2 RETURNING id`,
        [
          id,
          companyId,
          body.name ?? null,
          body.address !== undefined,
          body.address ?? null,
          body.timeZone ?? null,
          body.active ?? null,
        ],
      );
      return row ? this.findById(row.id) : null;
    } catch (err) {
      if (isUniqueViolation(err, 'support_points_company_id_name_key')) throw nameTaken();
      throw err;
    }
  }
}
