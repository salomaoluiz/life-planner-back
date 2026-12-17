import { Inject } from '@nestjs/common';

import { ListApiTokensInput, ListApiTokensSchema } from '@api-token/application/dto/ApiTokens';
import ApiTokenEntity from '@api-token/domain/entity/ApiTokenEntity';
import { IApiTokenRepository } from '@api-token/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 165 FR 22: every token of the user (the API resolves owner names and the current state).
export class ListApiTokensUseCase implements UseCaseWithParams<
  ListApiTokensInput,
  ApiTokenEntity[]
> {
  constructor(
    @Inject('IApiTokenRepository') private readonly tokenRepository: IApiTokenRepository,
  ) {}

  async execute(params: ListApiTokensInput): Promise<ApiTokenEntity[]> {
    const input = validate(ListApiTokensSchema, params);

    return this.tokenRepository.findTokensByUser(input.userId);
  }
}
