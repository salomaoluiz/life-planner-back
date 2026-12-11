import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  ChecklistTemplateRefInput,
  ChecklistTemplateRefSchema,
} from '@travel/application/dto/Checklist';
import { loadReadableTemplate } from '@travel/application/service/ChecklistTemplateAccess';
import { isArchived } from '@travel/application/service/TripAccess';
import { TripChecklistTemplateEntity } from '@travel/domain/entity/TripChecklistTemplateEntity';
import { ITripChecklistTemplateRepository } from '@travel/domain/repository';

export class GetChecklistTemplateUseCase implements UseCaseWithParams<
  ChecklistTemplateRefInput,
  { canWrite: boolean; template: TripChecklistTemplateEntity }
> {
  constructor(
    @Inject('ITripChecklistTemplateRepository')
    private readonly templates: ITripChecklistTemplateRepository,
  ) {}

  async execute(
    params: ChecklistTemplateRefInput,
  ): Promise<{ canWrite: boolean; template: TripChecklistTemplateEntity }> {
    const input = validate(ChecklistTemplateRefSchema, params);
    const template = await loadReadableTemplate(this.templates, input.accessibleOwners, input.id);

    return { canWrite: !isArchived(input.accessibleOwners, template), template };
  }
}
