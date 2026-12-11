import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  ListChecklistTemplatesInput,
  ListChecklistTemplatesSchema,
} from '@travel/application/dto/Checklist';
import { isArchived } from '@travel/application/service/TripAccess';
import { TripChecklistTemplateSummary } from '@travel/domain/entity/TripChecklistTemplateEntity';
import { ITripChecklistTemplateRepository } from '@travel/domain/repository';
import {
  ChecklistPreset,
  getPreset,
  PRESET_KEYS,
} from '@travel/domain/service/TripChecklistPresets';

export interface ChecklistTemplatesResult {
  items: ({ canWrite: boolean } & TripChecklistTemplateSummary)[];
  presets: ChecklistPreset[];
}

// Spec 155 FR 10, 12 and section 7: the presets in the request language and every template of every readable owner.
export class ListChecklistTemplatesUseCase implements UseCaseWithParams<
  ListChecklistTemplatesInput,
  ChecklistTemplatesResult
> {
  constructor(
    @Inject('ITripChecklistTemplateRepository')
    private readonly templates: ITripChecklistTemplateRepository,
  ) {}

  async execute(params: ListChecklistTemplatesInput): Promise<ChecklistTemplatesResult> {
    const input = validate(ListChecklistTemplatesSchema, params);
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
      presets: PRESET_KEYS.map((key) => getPreset(key, input.locale)),
    };
  }
}
