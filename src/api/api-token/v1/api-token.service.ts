import { Injectable } from '@nestjs/common';

import { CreateApiTokenUseCase } from '@api-token/application/use-case/CreateApiTokenUseCase';
import { ListApiTokensUseCase } from '@api-token/application/use-case/ListApiTokensUseCase';
import { RevokeApiTokenUseCase } from '@api-token/application/use-case/RevokeApiTokenUseCase';
import ApiTokenEntity from '@api-token/domain/entity/ApiTokenEntity';
import { stateOf } from '@api-token/domain/service/ApiTokenRules';
import { ApiTokenItemApi, CreateApiTokenApiInput } from '@api/api-token/v1/dto/api-token.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { FindUserByIdUseCase } from '@user/application/use-case/FindUserByIdUseCase';

interface OwnerContext {
  accessibleOwners: { archived?: boolean; owner: OwnerType; ownerId: string }[];
  familyNames: Record<string, string>;
  now: Date;
  userId: string;
  userName: string;
}

@Injectable()
export class ApiTokenService {
  constructor(
    private readonly createApiTokenUseCase: CreateApiTokenUseCase,
    private readonly findUserByIdUseCase: FindUserByIdUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly listApiTokensUseCase: ListApiTokensUseCase,
    private readonly revokeApiTokenUseCase: RevokeApiTokenUseCase,
  ) {}

  async create(
    userId: string,
    input: CreateApiTokenApiInput,
  ): Promise<{ item: ApiTokenItemApi; token: string }> {
    const context = await this.ownerContext(userId);
    const { item, token } = await this.createApiTokenUseCase.execute({
      ...input,
      accessibleOwners: context.accessibleOwners,
      userId,
    });

    return { item: this.toOutput(item, context), token };
  }

  async findAll(userId: string): Promise<{ items: ApiTokenItemApi[] }> {
    const context = await this.ownerContext(userId);
    const tokens = await this.listApiTokensUseCase.execute({ userId });

    return { items: tokens.map((token) => this.toOutput(token, context)) };
  }

  private async ownerContext(userId: string): Promise<OwnerContext> {
    const [families, user] = await Promise.all([
      this.getUserFamilyAccessUseCase.execute(userId),
      this.findUserByIdUseCase.execute({ id: userId }),
    ]);

    return {
      accessibleOwners: [
        { owner: OwnerType.USER, ownerId: userId },
        ...families.map((family) => ({
          archived: family.archived,
          owner: OwnerType.FAMILY,
          ownerId: family.familyId,
        })),
      ],
      familyNames: Object.fromEntries(families.map((family) => [family.familyId, family.name])),
      now: new Date(),
      userId,
      userName: user.name,
    };
  }

  async revoke(userId: string, id: string): Promise<void> {
    await this.revokeApiTokenUseCase.execute({ id, userId });
  }

  private toOutput(token: ApiTokenEntity, context: OwnerContext): ApiTokenItemApi {
    const hasAccess =
      token.owner === OwnerType.USER
        ? token.ownerId === context.userId
        : context.accessibleOwners.some(
            (owner) => owner.owner === OwnerType.FAMILY && owner.ownerId === token.ownerId,
          );
    let ownerName: null | string = null;

    if (token.owner === OwnerType.USER) {
      ownerName = token.ownerId === context.userId ? context.userName : null;
    } else if (hasAccess) {
      ownerName = context.familyNames[token.ownerId] ?? null;
    }

    return {
      createdAt: token.createdAt.toISOString(),
      expiresAt: token.expiresAt?.toISOString() ?? null,
      id: token.id,
      lastUsedAt: token.lastUsedAt?.toISOString() ?? null,
      name: token.name,
      owner: token.owner,
      ownerId: token.ownerId,
      ownerName,
      prefix: token.prefix,
      scope: token.scope,
      state: stateOf(
        { expiresAt: token.expiresAt, hasAccess, revokedAt: token.revokedAt },
        context.now,
      ),
    };
  }
}
