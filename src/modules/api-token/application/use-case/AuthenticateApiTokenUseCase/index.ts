import { Inject, UnauthorizedException } from '@nestjs/common';

import {
  AuthenticateApiTokenInput,
  AuthenticateApiTokenSchema,
  AuthenticatedApiToken,
} from '@api-token/application/dto/ApiTokens';
import { IApiTokenRepository } from '@api-token/domain/repository';
import { hashTokenValue } from '@api-token/domain/service/ApiTokenRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { IUserExistsCheck, USER_EXISTS_CHECK } from '@shared/infra/http/guards/types';
import { validate } from '@shared/infra/validation';

// Spec 165 FR 20-21: a token is valid when its hash is known, it is not revoked or expired and its user still exists.
// Any failure answers 401 with no detail. `last_used_at` is updated at most once per minute.
export const LAST_USED_TOUCH_INTERVAL_MS = 60_000;

export class AuthenticateApiTokenUseCase implements UseCaseWithParams<
  AuthenticateApiTokenInput,
  AuthenticatedApiToken
> {
  constructor(
    @Inject('IApiTokenRepository') private readonly tokenRepository: IApiTokenRepository,
    @Inject(USER_EXISTS_CHECK) private readonly userExistsCheck: IUserExistsCheck,
  ) {}

  async execute(params: AuthenticateApiTokenInput): Promise<AuthenticatedApiToken> {
    const input = validate(AuthenticateApiTokenSchema, params);
    const now = new Date();
    const token = await this.tokenRepository.findTokenByHash(hashTokenValue(input.token));

    if (
      !token ||
      token.revokedAt ||
      (token.expiresAt && token.expiresAt.getTime() <= now.getTime())
    ) {
      throw new UnauthorizedException();
    }

    if (!(await this.userExistsCheck.execute(token.userId))) {
      throw new UnauthorizedException();
    }

    if (
      !token.lastUsedAt ||
      now.getTime() - token.lastUsedAt.getTime() >= LAST_USED_TOUCH_INTERVAL_MS
    ) {
      await this.tokenRepository.touchLastUsed(
        token.id,
        now,
        new Date(now.getTime() - LAST_USED_TOUCH_INTERVAL_MS),
      );
    }

    return {
      defaultAccountId: token.defaultAccountId,
      defaultCreditCardId: token.defaultCreditCardId,
      id: token.id,
      owner: token.owner,
      ownerId: token.ownerId,
      scope: token.scope,
      userId: token.userId,
    };
  }
}
