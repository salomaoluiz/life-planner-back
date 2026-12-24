import { Inject, NotFoundException } from '@nestjs/common';

import { UpdateTemplateInput, UpdateTemplateSchema } from '@routine/application/dto/Template';
import { ensureOwnerWritable, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import {
  RoutineTemplateView,
  templateItemData,
  toTemplateView,
} from '@routine/domain/entity/RoutineTemplateEntity';
import { RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineTemplateRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 184 FR 21: rename and/or change the description (null clears). A template of an archived family is never changed.
export class UpdateRoutineTemplateUseCase implements UseCaseWithParams<
  UpdateTemplateInput,
  RoutineTemplateView
> {
  constructor(
    @Inject('IRoutineTemplateRepository') private readonly templates: IRoutineTemplateRepository,
  ) {}

  async execute(params: UpdateTemplateInput): Promise<RoutineTemplateView> {
    const input = validate(UpdateTemplateSchema, params);

    return withRoutineErrors(async () => {
      const found = await this.templates.findWithTasks(input.id);

      if (!found || !hasOwnerAccess(input.accessibleOwners, found.template)) {
        throw new NotFoundException();
      }

      ensureOwnerWritable(input.accessibleOwners, found.template);

      const { owner, ownerId } = found.template;

      if (
        input.name !== undefined &&
        (await this.templates.existsName(owner, ownerId, input.name, input.id))
      ) {
        throw new RoutineError(
          RoutineErrorCode.ROUTINE_TEMPLATE_NAME_TAKEN,
          'A template with this name exists',
        );
      }

      const updated = await this.templates.update(input.id, {
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.description === undefined ? {} : { description: input.description }),
      });

      return toTemplateView(updated, templateItemData(found.tasks), input.accessibleOwners);
    });
  }
}
