import { Inject, NotFoundException } from '@nestjs/common';

import { UpdateApiTokenInput, UpdateApiTokenSchema } from '@api-token/application/dto/ApiTokens';
import ApiTokenEntity from '@api-token/domain/entity/ApiTokenEntity';
import { IApiTokenRepository } from '@api-token/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 166 FR 12: renames a token and/or sets its default destination (account or card). Setting one clears the
// other; `null` clears it; an absent field keeps its value. The destination is validated by the API layer, which can
// read the finance data this module never imports. Revoked or foreign tokens answer 404.
export class UpdateApiTokenUseCase implements UseCaseWithParams<
  UpdateApiTokenInput,
  ApiTokenEntity
> {
  constructor(
    @Inject('IApiTokenRepository') private readonly tokenRepository: IApiTokenRepository,
  ) {}

  async execute(params: UpdateApiTokenInput): Promise<ApiTokenEntity> {
    const input = validate(UpdateApiTokenSchema, params);
    const destinationGiven =
      input.defaultAccountId !== undefined || input.defaultCreditCardId !== undefined;
    const token = await this.tokenRepository.updateToken(input.id, input.userId, {
      defaultAccountId: destinationGiven ? (input.defaultAccountId ?? null) : undefined,
      defaultCreditCardId: destinationGiven ? (input.defaultCreditCardId ?? null) : undefined,
      name: input.name,
    });

    if (!token) {
      throw new NotFoundException();
    }

    return token;
  }
}
