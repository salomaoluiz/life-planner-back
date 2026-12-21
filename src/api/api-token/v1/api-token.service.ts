import { Injectable, UnprocessableEntityException } from '@nestjs/common';

import { CreateApiTokenUseCase } from '@api-token/application/use-case/CreateApiTokenUseCase';
import { ListApiTokensUseCase } from '@api-token/application/use-case/ListApiTokensUseCase';
import { RevokeApiTokenUseCase } from '@api-token/application/use-case/RevokeApiTokenUseCase';
import { UpdateApiTokenUseCase } from '@api-token/application/use-case/UpdateApiTokenUseCase';
import ApiTokenEntity from '@api-token/domain/entity/ApiTokenEntity';
import { stateOf } from '@api-token/domain/service/ApiTokenRules';
import {
  ApiTokenItemApi,
  CreateApiTokenApiInput,
  UpdateApiTokenApiInput,
} from '@api/api-token/v1/dto/api-token.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetAccountsByIdsUseCase } from '@finance/application/use-case/GetAccountsByIdsUseCase';
import { GetCreditCardByIdUseCase } from '@finance/application/use-case/GetCreditCardByIdUseCase';
import { AccountStatus } from '@finance/domain/enum';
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
    private readonly getAccountsByIdsUseCase: GetAccountsByIdsUseCase,
    private readonly getCreditCardByIdUseCase: GetCreditCardByIdUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly listApiTokensUseCase: ListApiTokensUseCase,
    private readonly revokeApiTokenUseCase: RevokeApiTokenUseCase,
    private readonly updateApiTokenUseCase: UpdateApiTokenUseCase,
  ) {}

  async create(
    userId: string,
    input: CreateApiTokenApiInput,
  ): Promise<{ item: ApiTokenItemApi; token: string }> {
    const context = await this.ownerContext(userId);
    const target = context.accessibleOwners.find((owner) => owner.ownerId === input.ownerId);

    if (target) {
      await this.assertDestination(context, target.owner, input.ownerId, input);
    }

    const { item, token } = await this.createApiTokenUseCase.execute({
      ...input,
      accessibleOwners: context.accessibleOwners,
      userId,
    });

    return { item: this.toOutput(item, context), token };
  }

  // Spec 166 FR 12: the default destination must be an active account or card of the token's owner (422
  // `DEFAULT_DESTINATION_INVALID`). The check lives here because the token module never imports finance.
  private async assertDestination(
    context: OwnerContext,
    owner: OwnerType,
    ownerId: string,
    input: { defaultAccountId?: null | string; defaultCreditCardId?: null | string },
  ): Promise<void> {
    function invalid() {
      return new UnprocessableEntityException({
        code: 'DEFAULT_DESTINATION_INVALID',
        message: 'Default destination is invalid',
        statusCode: 422,
      });
    }

    if (input.defaultAccountId) {
      const [account] = await this.getAccountsByIdsUseCase.execute({
        accessibleOwners: context.accessibleOwners,
        ids: [input.defaultAccountId],
      });

      if (
        !account ||
        account.status !== AccountStatus.ACTIVE ||
        account.owner !== owner ||
        account.ownerId !== ownerId
      ) {
        throw invalid();
      }
    }

    if (input.defaultCreditCardId) {
      const card = await this.getCreditCardByIdUseCase
        .execute({ accessibleOwners: context.accessibleOwners, id: input.defaultCreditCardId })
        .catch(() => undefined);

      if (
        !card ||
        card.status === AccountStatus.ARCHIVED ||
        card.owner !== owner ||
        card.ownerId !== ownerId
      ) {
        throw invalid();
      }
    }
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
      defaultAccountId: token.defaultAccountId,
      defaultCreditCardId: token.defaultCreditCardId,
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

  async update(
    userId: string,
    id: string,
    input: UpdateApiTokenApiInput,
  ): Promise<ApiTokenItemApi> {
    const context = await this.ownerContext(userId);
    const tokens = await this.listApiTokensUseCase.execute({ userId });
    const current = tokens.find((token) => token.id === id);

    if (current) {
      await this.assertDestination(context, current.owner, current.ownerId, input);
    }

    const token = await this.updateApiTokenUseCase.execute({ ...input, id, userId });

    return this.toOutput(token, context);
  }
}
