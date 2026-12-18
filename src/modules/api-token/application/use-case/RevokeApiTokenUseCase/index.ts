import { Inject, NotFoundException } from '@nestjs/common';

import { RevokeApiTokenInput, RevokeApiTokenSchema } from '@api-token/application/dto/ApiTokens';
import ApiTokenEntity from '@api-token/domain/entity/ApiTokenEntity';
import { IApiTokenRepository } from '@api-token/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 165 FR 22: revokes only the token of the calling user (404 otherwise). Revoking twice keeps `revoked_at`.
export class RevokeApiTokenUseCase implements UseCaseWithParams<
  RevokeApiTokenInput,
  ApiTokenEntity
> {
  constructor(
    @Inject('IApiTokenRepository') private readonly tokenRepository: IApiTokenRepository,
  ) {}

  async execute(params: RevokeApiTokenInput): Promise<ApiTokenEntity> {
    const input = validate(RevokeApiTokenSchema, params);
    const token = await this.tokenRepository.revokeToken(input.id, input.userId, new Date());

    if (!token) {
      throw new NotFoundException();
    }

    return token;
  }
}
