import { Inject } from '@nestjs/common';

import {
  DeleteApiTokensByOwnerInput,
  DeleteApiTokensByOwnerSchema,
} from '@api-token/application/dto/ApiTokens';
import { IApiTokenRepository } from '@api-token/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 165 section 4: deleting a family deletes the tokens targeting it (they no longer work when a user leaves, and
// the deleted family purge removes them). Idempotent.
export class DeleteApiTokensByOwnerUseCase implements UseCaseWithParams<
  DeleteApiTokensByOwnerInput,
  number
> {
  constructor(
    @Inject('IApiTokenRepository') private readonly tokenRepository: IApiTokenRepository,
  ) {}

  async execute(params: DeleteApiTokensByOwnerInput): Promise<number> {
    const input = validate(DeleteApiTokensByOwnerSchema, params);

    return this.tokenRepository.deleteTokensByOwner(input.owner, input.ownerId);
  }
}
