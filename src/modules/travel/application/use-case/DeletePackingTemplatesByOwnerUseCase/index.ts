import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  DeletePackingTemplatesByOwnerInput,
  DeletePackingTemplatesByOwnerSchema,
} from '@travel/application/dto/Packing';
import { ITripPackingTemplateRepository } from '@travel/domain/repository';

// Spec 156 section 4: family delete and account purge, after the trips.
export class DeletePackingTemplatesByOwnerUseCase implements UseCaseWithParams<
  DeletePackingTemplatesByOwnerInput,
  number
> {
  constructor(
    @Inject('ITripPackingTemplateRepository')
    private readonly templates: ITripPackingTemplateRepository,
  ) {}

  async execute(params: DeletePackingTemplatesByOwnerInput): Promise<number> {
    const input = validate(DeletePackingTemplatesByOwnerSchema, params);

    return this.templates.deleteByOwner({ owner: input.owner, ownerId: input.ownerId });
  }
}
