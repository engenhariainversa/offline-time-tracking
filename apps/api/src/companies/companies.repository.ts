import { Injectable } from '@nestjs/common';
import type { Company } from '@repo/api-contract';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class CompaniesRepository {
  constructor(private readonly db: DatabaseService) {}

  findById(id: string): Promise<Company | null> {
    return this.db.one<Company>(`SELECT id, name, document FROM companies WHERE id = $1`, [id]);
  }
}
