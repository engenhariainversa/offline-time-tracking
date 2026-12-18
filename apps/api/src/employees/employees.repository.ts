import { Injectable } from '@nestjs/common';
import type { CreateEmployeeBody, Employee, EmployeeListQuery, UpdateEmployeeBody } from '@repo/api-contract';
import { EMPLOYEE_CODE_MAX } from '@repo/api-contract';
import { ApiException } from '../common/api-exception';
import { isUniqueViolation } from '../common/pg-errors';
import { DatabaseService } from '../database/database.service';

interface EmployeeRow {
  id: string;
  support_point_id: string;
  name: string;
  code: number;
  registration: string;
  role: string | null;
  active: boolean;
}

const SELECT = `SELECT id, support_point_id, name, code, registration, role, active FROM employees`;

const toEmployee = (r: EmployeeRow): Employee => ({
  id: r.id,
  supportPointId: r.support_point_id,
  name: r.name,
  code: r.code,
  registration: r.registration,
  role: r.role,
  active: r.active,
});

/** Maps the unique violations of a write to stable 409 codes. */
function conflictOf(err: unknown): ApiException | null {
  if (isUniqueViolation(err, 'employees_company_code_active_key')) {
    return new ApiException(
      409,
      'EMPLOYEE_CODE_TAKEN',
      'Another active employee of the company already has this code.',
    );
  }
  if (isUniqueViolation(err, 'employees_company_id_registration_key')) {
    return new ApiException(
      409,
      'EMPLOYEE_REGISTRATION_TAKEN',
      'Another employee of the company already has this registration.',
    );
  }
  return null;
}

@Injectable()
export class EmployeesRepository {
  constructor(private readonly db: DatabaseService) {}

  /** Employees of a company (admin view), with the optional filters of the list query. */
  async listByCompany(companyId: string, query: EmployeeListQuery = {}): Promise<Employee[]> {
    const rows = await this.db.query<EmployeeRow>(
      `${SELECT} WHERE company_id = $1
         AND ($2::uuid IS NULL OR support_point_id = $2)
         AND ($3::boolean IS NULL OR active = $3)
         AND ($4::text IS NULL OR name ILIKE '%' || $4 || '%' OR registration ILIKE '%' || $4 || '%'
              OR code::text = $4)
       ORDER BY name`,
      [companyId, query.supportPointId ?? null, query.active ?? null, query.q || null],
    );
    return rows.map(toEmployee);
  }

  /** Every active employee of the company: what a device downloads (D3: punch at any point). */
  async listActiveByCompany(companyId: string): Promise<Employee[]> {
    const rows = await this.db.query<EmployeeRow>(`${SELECT} WHERE company_id = $1 AND active ORDER BY name`, [
      companyId,
    ]);
    return rows.map(toEmployee);
  }

  async findInCompany(id: string, companyId: string): Promise<Employee | null> {
    const row = await this.db.one<EmployeeRow>(`${SELECT} WHERE id = $1 AND company_id = $2`, [id, companyId]);
    return row ? toEmployee(row) : null;
  }

  /** Employees of the company among `ids` (active or not), keyed by id. */
  async findManyInCompany(companyId: string, ids: string[]): Promise<Map<string, Employee>> {
    const rows = await this.db.query<EmployeeRow>(`${SELECT} WHERE company_id = $1 AND id = ANY($2::uuid[])`, [
      companyId,
      ids,
    ]);
    return new Map(rows.map((r) => [r.id, toEmployee(r)]));
  }

  /** Lowest code not used by an active employee of the company; null when all are taken. */
  async nextFreeCode(companyId: string): Promise<number | null> {
    const row = await this.db.one<{ code: number }>(
      `SELECT c AS code FROM generate_series(0, $2::int) c
       WHERE NOT EXISTS (SELECT 1 FROM employees WHERE company_id = $1 AND active AND code = c)
       ORDER BY c LIMIT 1`,
      [companyId, EMPLOYEE_CODE_MAX],
    );
    return row ? row.code : null;
  }

  async create(companyId: string, body: CreateEmployeeBody): Promise<Employee> {
    try {
      const row = await this.db.one<EmployeeRow>(
        `INSERT INTO employees (company_id, support_point_id, name, code, registration, role)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, support_point_id, name, code, registration, role, active`,
        [companyId, body.supportPointId, body.name, body.code, body.registration, body.role ?? null],
      );
      return toEmployee(row!);
    } catch (err) {
      throw conflictOf(err) ?? err;
    }
  }

  /** Updates only the fields present in `body`; null when the employee is not in the company. */
  async update(id: string, companyId: string, body: UpdateEmployeeBody): Promise<Employee | null> {
    try {
      const row = await this.db.one<EmployeeRow>(
        `UPDATE employees SET
           support_point_id = COALESCE($3, support_point_id),
           name = COALESCE($4, name),
           code = COALESCE($5, code),
           registration = COALESCE($6, registration),
           role = CASE WHEN $7::boolean THEN $8 ELSE role END,
           active = COALESCE($9, active),
           updated_at = now()
         WHERE id = $1 AND company_id = $2
         RETURNING id, support_point_id, name, code, registration, role, active`,
        [
          id,
          companyId,
          body.supportPointId ?? null,
          body.name ?? null,
          body.code ?? null,
          body.registration ?? null,
          body.role !== undefined,
          body.role ?? null,
          body.active ?? null,
        ],
      );
      return row ? toEmployee(row) : null;
    } catch (err) {
      throw conflictOf(err) ?? err;
    }
  }
}
