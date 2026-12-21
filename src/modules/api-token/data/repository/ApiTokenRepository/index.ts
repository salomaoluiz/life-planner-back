import { Inject, Injectable } from '@nestjs/common';

import { ApiTokenMapper } from '@api-token/data/datasource/mapper/ApiTokenMapper';
import { IApiTokenDatasource } from '@api-token/data/repository/datasource/IApiTokenDatasource';
import ApiTokenEntity from '@api-token/domain/entity/ApiTokenEntity';
import {
  CreateTokenRepositoryParams,
  IApiTokenRepository,
  UpdateTokenRepositoryParams,
} from '@api-token/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

@Injectable()
export class ApiTokenRepository implements IApiTokenRepository {
  constructor(
    @Inject('IApiTokenDatasource') private readonly tokenDatasource: IApiTokenDatasource,
  ) {}

  async countActiveTokensByUser(userId: string, now: Date): Promise<number> {
    return this.tokenDatasource.countActive(userId, now);
  }

  async createToken(params: CreateTokenRepositoryParams): Promise<ApiTokenEntity> {
    const row = await this.tokenDatasource.create({
      default_account_id: params.defaultAccountId ?? null,
      default_credit_card_id: params.defaultCreditCardId ?? null,
      expires_at: params.expiresAt,
      name: params.name,
      owner: params.owner,
      owner_id: params.ownerId,
      prefix: params.prefix,
      scope: params.scope,
      token_hash: params.tokenHash,
      user_id: params.userId,
    });

    return ApiTokenMapper.toDomain(row);
  }

  async deleteTokensByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    return this.tokenDatasource.deleteByOwner(owner, ownerId);
  }

  async findTokenByHash(tokenHash: string): Promise<ApiTokenEntity | undefined> {
    const row = await this.tokenDatasource.findByHash(tokenHash);

    return row ? ApiTokenMapper.toDomain(row) : undefined;
  }

  async findTokenById(id: string): Promise<ApiTokenEntity | undefined> {
    const row = await this.tokenDatasource.findById(id);

    return row ? ApiTokenMapper.toDomain(row) : undefined;
  }

  async findTokensByUser(userId: string): Promise<ApiTokenEntity[]> {
    const rows = await this.tokenDatasource.findByUser(userId);

    return rows.map((row) => ApiTokenMapper.toDomain(row));
  }

  async revokeToken(id: string, userId: string, now: Date): Promise<ApiTokenEntity | undefined> {
    const row = await this.tokenDatasource.revoke(id, userId, now);

    return row ? ApiTokenMapper.toDomain(row) : undefined;
  }

  async touchLastUsed(id: string, now: Date, olderThan: Date): Promise<void> {
    await this.tokenDatasource.touchLastUsed(id, now, olderThan);
  }

  async updateToken(
    id: string,
    userId: string,
    params: UpdateTokenRepositoryParams,
  ): Promise<ApiTokenEntity | undefined> {
    const row = await this.tokenDatasource.update(id, userId, {
      default_account_id: params.defaultAccountId,
      default_credit_card_id: params.defaultCreditCardId,
      name: params.name,
    });

    return row ? ApiTokenMapper.toDomain(row) : undefined;
  }
}
