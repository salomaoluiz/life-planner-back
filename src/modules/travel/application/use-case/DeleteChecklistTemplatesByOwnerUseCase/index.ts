import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  DeleteChecklistTemplatesByOwnerInput,
  DeleteChecklistTemplatesByOwnerSchema,
} from '@travel/application/dto/Checklist';
import { ITripChecklistTemplateRepository } from '@travel/domain/repository';

// Spec 155 section 4: family delete and account purge, after the trips.
export class DeleteChecklistTemplatesByOwnerUseCase implements UseCaseWithParams<
  DeleteChecklistTemplatesByOwnerInput,
  number
> {
  constructor(
    @Inject('ITripChecklistTemplateRepository')
    private readonly templates: ITripChecklistTemplateRepository,
  ) {}

  async execute(params: DeleteChecklistTemplatesByOwnerInput): Promise<number> {
    const input = validate(DeleteChecklistTemplatesByOwnerSchema, params);

    return this.templates.deleteByOwner({ owner: input.owner, ownerId: input.ownerId });
  }
}
