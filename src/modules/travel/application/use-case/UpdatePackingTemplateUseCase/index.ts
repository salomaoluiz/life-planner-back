import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  UpdatePackingTemplateInput,
  UpdatePackingTemplateSchema,
} from '@travel/application/dto/Packing';
import {
  assertPackingTemplateItems,
  loadWritablePackingTemplate,
  packingTemplateNameInUse,
} from '@travel/application/service/PackingTemplateAccess';
import { TripPackingTemplateEntity } from '@travel/domain/entity/TripPackingTemplateEntity';
import { ITripPackingTemplateRepository } from '@travel/domain/repository';
import { checklistTitleKey } from '@travel/domain/service/ChecklistTitleKey';

// Spec 156 FR 17, 19: a new name and/or the whole item list; trips it was applied to never change.
export class UpdatePackingTemplateUseCase implements UseCaseWithParams<
  UpdatePackingTemplateInput,
  TripPackingTemplateEntity
> {
  constructor(
    @Inject('ITripPackingTemplateRepository')
    private readonly templates: ITripPackingTemplateRepository,
  ) {}

  async execute(params: UpdatePackingTemplateInput): Promise<TripPackingTemplateEntity> {
    const input = validate(UpdatePackingTemplateSchema, params);
    const template = await loadWritablePackingTemplate(
      this.templates,
      input.accessibleOwners,
      input.id,
    );
    const name = input.name?.replace(/\s+/g, ' ');
    const nameKey = name === undefined ? undefined : checklistTitleKey(name);

    if (input.items) {
      assertPackingTemplateItems(input.items);
    }
    if (nameKey !== undefined && nameKey !== template.nameKey) {
      const other = await this.templates.findByNameKey(template, nameKey);

      if (other && other.id !== template.id) {
        throw packingTemplateNameInUse();
      }
    }

    return this.templates.replace(template.id, {
      ...(input.items === undefined ? {} : { items: input.items }),
      ...(name === undefined ? {} : { name, nameKey }),
    });
  }
}
