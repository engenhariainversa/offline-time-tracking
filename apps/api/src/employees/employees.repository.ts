import { Injectable } from '@nestjs/common';
import type { Employee } from '@repo/api-contract';
import { DatabaseService } from '../database/database.service';

interface EmployeeRow {
  id: string;
  support_point_id: string;
  name: string;
  registration: string;
  role: string | null;
  active: boolean;
}

const SELECT = `SELECT id, support_point_id, name, registration, role, active FROM employees`;

const toEmployee = (r: EmployeeRow): Employee => ({
  id: r.id,
  supportPointId: r.support_point_id,
  name: r.name,
  registration: r.registration,
  role: r.role,
  active: r.active,
});

@Injectable()
export class EmployeesRepository {
  constructor(private readonly db: DatabaseService) {}

  /** All employees of a company (admin view), optionally limited to one support point. */
  async listByCompany(companyId: string, supportPointId?: string): Promise<Employee[]> {
    const rows = supportPointId
      ? await this.db.query<EmployeeRow>(`${SELECT} WHERE company_id = $1 AND support_point_id = $2 ORDER BY name`, [
          companyId,
          supportPointId,
        ])
      : await this.db.query<EmployeeRow>(`${SELECT} WHERE company_id = $1 ORDER BY name`, [companyId]);
    return rows.map(toEmployee);
  }

  /** Active employees of a support point: what a device downloads. */
  async listActiveBySupportPoint(supportPointId: string): Promise<Employee[]> {
    const rows = await this.db.query<EmployeeRow>(`${SELECT} WHERE support_point_id = $1 AND active ORDER BY name`, [
      supportPointId,
    ]);
    return rows.map(toEmployee);
  }
}
