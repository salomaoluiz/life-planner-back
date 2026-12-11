import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  ChecklistTemplateRefInput,
  ChecklistTemplateRefSchema,
} from '@travel/application/dto/Checklist';
import { loadWritableTemplate } from '@travel/application/service/ChecklistTemplateAccess';
import { ITripChecklistTemplateRepository } from '@travel/domain/repository';

export class DeleteChecklistTemplateUseCase implements UseCaseWithParams<
  ChecklistTemplateRefInput,
  void
> {
  constructor(
    @Inject('ITripChecklistTemplateRepository')
    private readonly templates: ITripChecklistTemplateRepository,
  ) {}

  async execute(params: ChecklistTemplateRefInput): Promise<void> {
    const input = validate(ChecklistTemplateRefSchema, params);
    const template = await loadWritableTemplate(this.templates, input.accessibleOwners, input.id);

    await this.templates.deleteById(template.id);
  }
}
