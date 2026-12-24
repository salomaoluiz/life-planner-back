import { Inject, NotFoundException } from '@nestjs/common';

import { DeleteTemplateInput, DeleteTemplateSchema } from '@routine/application/dto/Template';
import { ensureOwnerWritable } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { IRoutineTemplateRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 184 FR 21: deletes a template (its tasks cascade); routines made from it are not touched. An archived family keeps its templates.
export class DeleteRoutineTemplateUseCase implements UseCaseWithParams<DeleteTemplateInput, void> {
  constructor(
    @Inject('IRoutineTemplateRepository') private readonly templates: IRoutineTemplateRepository,
  ) {}

  async execute(params: DeleteTemplateInput): Promise<void> {
    const input = validate(DeleteTemplateSchema, params);
    const template = await this.templates.findById(input.id);

    if (!template || !hasOwnerAccess(input.accessibleOwners, template)) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, template);
    await this.templates.delete(input.id);
  }
}
