import { Inject, NotFoundException } from '@nestjs/common';

import { GetTemplateInput, GetTemplateSchema } from '@routine/application/dto/Template';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import {
  RoutineTemplateTaskEntity,
  RoutineTemplateView,
  templateItemData,
  toTemplateView,
} from '@routine/domain/entity/RoutineTemplateEntity';
import { IRoutineTemplateRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 184: a template with its tasks; 404 when it does not exist or its owner is not readable.
export class GetRoutineTemplateUseCase implements UseCaseWithParams<
  GetTemplateInput,
  { tasks: RoutineTemplateTaskEntity[]; template: RoutineTemplateView }
> {
  constructor(
    @Inject('IRoutineTemplateRepository') private readonly templates: IRoutineTemplateRepository,
  ) {}

  async execute(
    params: GetTemplateInput,
  ): Promise<{ tasks: RoutineTemplateTaskEntity[]; template: RoutineTemplateView }> {
    const input = validate(GetTemplateSchema, params);
    const found = await this.templates.findWithTasks(input.id);

    if (!found || !hasOwnerAccess(input.accessibleOwners, found.template)) {
      throw new NotFoundException();
    }

    return {
      tasks: found.tasks,
      template: toTemplateView(
        found.template,
        templateItemData(found.tasks),
        input.accessibleOwners,
      ),
    };
  }
}
