import { Inject } from '@nestjs/common';

import { OwnerPurgeInput, OwnerPurgeSchema } from '@routine/application/dto/Routine';
import { IRoutineTemplateRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 184: family delete and account purge remove the templates of the owner (their tasks cascade). Idempotent.
export class DeleteRoutineTemplatesByOwnerUseCase implements UseCaseWithParams<
  OwnerPurgeInput,
  number
> {
  constructor(
    @Inject('IRoutineTemplateRepository') private readonly templates: IRoutineTemplateRepository,
  ) {}

  async execute(params: OwnerPurgeInput): Promise<number> {
    const input = validate(OwnerPurgeSchema, params);

    return this.templates.deleteByOwner(input.owner, input.ownerId);
  }
}
