import { ForbiddenException, Inject, UnprocessableEntityException } from '@nestjs/common';

import { CreateApiTokenInput, CreateApiTokenSchema } from '@api-token/application/dto/ApiTokens';
import ApiTokenEntity from '@api-token/domain/entity/ApiTokenEntity';
import { IApiTokenRepository } from '@api-token/domain/repository';
import {
  expiryFor,
  generateTokenValue,
  hashTokenValue,
  prefixOf,
} from '@api-token/domain/service/ApiTokenRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export const MAX_ACTIVE_API_TOKENS = 10;

export interface CreateApiTokenResult {
  item: ApiTokenEntity;
  token: string;
}

function invalid(code: string, message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message, statusCode: 422 });
}

// Spec 165 FR 18-19/22: validates the target owner (readable; archived family 422 OWNER_ARCHIVED), enforces the
// 10-active-token limit (422 TOKEN_LIMIT) and returns the raw token once (only its hash and prefix are stored).
export class CreateApiTokenUseCase implements UseCaseWithParams<
  CreateApiTokenInput,
  CreateApiTokenResult
> {
  constructor(
    @Inject('IApiTokenRepository') private readonly tokenRepository: IApiTokenRepository,
  ) {}

  async execute(params: CreateApiTokenInput): Promise<CreateApiTokenResult> {
    const input = validate(CreateApiTokenSchema, params);
    const target = input.accessibleOwners.find(
      (owner) =>
        owner.ownerId === input.ownerId &&
        (owner.owner === OwnerType.USER ? owner.ownerId === input.userId : true),
    );

    if (!target) {
      throw new ForbiddenException('Owner not accessible');
    }

    if (target.archived) {
      throw invalid('OWNER_ARCHIVED', 'Family is archived');
    }

    const now = new Date();

    if (
      (await this.tokenRepository.countActiveTokensByUser(input.userId, now)) >=
      MAX_ACTIVE_API_TOKENS
    ) {
      throw invalid('TOKEN_LIMIT', 'You can have at most 10 active tokens');
    }

    const token = generateTokenValue();
    const item = await this.tokenRepository.createToken({
      defaultAccountId: input.defaultAccountId ?? null,
      defaultCreditCardId: input.defaultCreditCardId ?? null,
      expiresAt: expiryFor(input.expiresIn, now),
      name: input.name,
      owner: target.owner,
      ownerId: input.ownerId,
      prefix: prefixOf(token),
      scope: input.scope,
      tokenHash: hashTokenValue(token),
      userId: input.userId,
    });

    return { item, token };
  }
}
