import { Injectable } from '@nestjs/common';

import {
  CreateApiTokenDatasourceParams,
  IApiTokenDatasource,
  UpdateApiTokenDatasourceParams,
} from '@api-token/data/repository/datasource/IApiTokenDatasource';
import { Database } from '@shared/infra/db/Database';

// Spec 165 FR 18-22: scoped API tokens. Only the hash is stored; reads never select through the relation.
@Injectable()
export class ApiTokenDatasource implements IApiTokenDatasource {
  constructor(private readonly db: Database) {}

  async countActive(user_id: string, now: Date): Promise<number> {
    return this.db.client.apiToken.count({
      where: {
        OR: [{ expires_at: null }, { expires_at: { gt: now } }],
        revoked_at: null,
        user_id,
      },
    });
  }

  async create(params: CreateApiTokenDatasourceParams) {
    return this.db.client.apiToken.create({ data: params });
  }

  async deleteByOwner(owner: 'FAMILY' | 'USER', owner_id: string): Promise<number> {
    const result = await this.db.client.apiToken.deleteMany({
      where: { owner, owner_id },
    });

    return result.count;
  }

  async findByHash(token_hash: string) {
    return this.db.client.apiToken.findUnique({ where: { token_hash } });
  }

  async findById(id: string) {
    return this.db.client.apiToken.findUnique({ where: { id } });
  }

  async findByUser(user_id: string) {
    return this.db.client.apiToken.findMany({
      orderBy: [{ created_at: 'desc' }, { id: 'asc' }],
      where: { user_id },
    });
  }

  async revoke(id: string, user_id: string, now: Date) {
    const existing = await this.db.client.apiToken.findFirst({ where: { id, user_id } });

    if (!existing || existing.revoked_at) {
      return existing;
    }

    return this.db.client.apiToken.update({
      data: { revoked_at: now },
      where: { id },
    });
  }

  async touchLastUsed(id: string, now: Date, older_than: Date): Promise<number> {
    const result = await this.db.client.apiToken.updateMany({
      data: { last_used_at: now },
      where: {
        id,
        OR: [{ last_used_at: null }, { last_used_at: { lt: older_than } }],
      },
    });

    return result.count;
  }

  async update(id: string, user_id: string, params: UpdateApiTokenDatasourceParams) {
    const existing = await this.db.client.apiToken.findFirst({
      where: { id, revoked_at: null, user_id },
    });

    if (!existing) {
      return null;
    }

    return this.db.client.apiToken.update({ data: params, where: { id } });
  }
}
