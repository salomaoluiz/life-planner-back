import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  ListPackingTemplatesInput,
  ListPackingTemplatesSchema,
} from '@travel/application/dto/Packing';
import { isArchived } from '@travel/application/service/TripAccess';
import { TripPackingTemplateSummary } from '@travel/domain/entity/TripPackingTemplateEntity';
import { ITripPackingTemplateRepository } from '@travel/domain/repository';
import {
  getPackingPreset,
  PACKING_PRESET_KEYS,
  PackingPreset,
} from '@travel/domain/service/PackingPresets';

export interface PackingTemplatesResult {
  items: ({ canWrite: boolean } & TripPackingTemplateSummary)[];
  presets: PackingPreset[];
}

// Spec 156 FR 15 and section 7: the preset in the request language and every template of every readable owner.
export class ListPackingTemplatesUseCase implements UseCaseWithParams<
  ListPackingTemplatesInput,
  PackingTemplatesResult
> {
  constructor(
    @Inject('ITripPackingTemplateRepository')
    private readonly templates: ITripPackingTemplateRepository,
  ) {}

  async execute(params: ListPackingTemplatesInput): Promise<PackingTemplatesResult> {
    const input = validate(ListPackingTemplatesSchema, params);
    const owners = input.accessibleOwners.map((access) => ({
      owner: access.owner,
      ownerId: access.ownerId,
    }));
    const summaries = await this.templates.listSummaries(owners);

    return {
      items: summaries.map((template) => ({
        ...template,
        canWrite: !isArchived(input.accessibleOwners, template),
      })),
      presets: PACKING_PRESET_KEYS.map((key) => getPackingPreset(key, input.locale)),
    };
  }
}
