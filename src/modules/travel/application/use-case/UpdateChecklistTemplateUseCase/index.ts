import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  UpdateChecklistTemplateInput,
  UpdateChecklistTemplateSchema,
} from '@travel/application/dto/Checklist';
import {
  assertTemplateItems,
  loadWritableTemplate,
  templateNameInUse,
} from '@travel/application/service/ChecklistTemplateAccess';
import { TripChecklistTemplateEntity } from '@travel/domain/entity/TripChecklistTemplateEntity';
import { ITripChecklistTemplateRepository } from '@travel/domain/repository';
import { checklistTitleKey } from '@travel/domain/service/ChecklistTitleKey';

// Spec 155 FR 12, 14: a new name and/or the whole item list; checklists it was applied to never change.
export class UpdateChecklistTemplateUseCase implements UseCaseWithParams<
  UpdateChecklistTemplateInput,
  TripChecklistTemplateEntity
> {
  constructor(
    @Inject('ITripChecklistTemplateRepository')
    private readonly templates: ITripChecklistTemplateRepository,
  ) {}

  async execute(params: UpdateChecklistTemplateInput): Promise<TripChecklistTemplateEntity> {
    const input = validate(UpdateChecklistTemplateSchema, params);
    const template = await loadWritableTemplate(this.templates, input.accessibleOwners, input.id);
    const name = input.name?.replace(/\s+/g, ' ');
    const nameKey = name === undefined ? undefined : checklistTitleKey(name);

    if (input.items) {
      assertTemplateItems(input.items);
    }
    if (nameKey !== undefined && nameKey !== template.nameKey) {
      const other = await this.templates.findByNameKey(template, nameKey);

      if (other && other.id !== template.id) {
        throw templateNameInUse();
      }
    }

    return this.templates.replace(template.id, {
      ...(input.items === undefined ? {} : { items: input.items }),
      ...(name === undefined ? {} : { name, nameKey }),
    });
  }
}
