import { Inject } from '@nestjs/common';

import { ListTemplatesInput, ListTemplatesSchema } from '@routine/application/dto/Template';
import { RoutineTemplateView, toTemplateView } from '@routine/domain/entity/RoutineTemplateEntity';
import { RoutineTemplateGroup } from '@routine/domain/enum';
import { IRoutineTemplateRepository } from '@routine/domain/repository';
import { RoutinePreset, routinePresets } from '@routine/domain/service/RoutineTemplatePresets';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface RoutineTemplateList {
  groups: { key: RoutineTemplateGroup; name: string }[];
  items: RoutineTemplateView[];
  presets: RoutinePreset[];
}

// Spec 184 FR 23: the app presets (code, no query) and every template of the owners the caller reads (one read).
export class ListRoutineTemplatesUseCase implements UseCaseWithParams<
  ListTemplatesInput,
  RoutineTemplateList
> {
  constructor(
    @Inject('IRoutineTemplateRepository') private readonly templates: IRoutineTemplateRepository,
  ) {}

  async execute(params: ListTemplatesInput): Promise<RoutineTemplateList> {
    const input = validate(ListTemplatesSchema, params);
    const { groups, presets } = routinePresets(input.locale);
    const rows = await this.templates.listByOwners(
      input.accessibleOwners.map(({ owner, ownerId }) => ({ owner, ownerId })),
    );

    return {
      groups,
      items: rows.map((row) => toTemplateView(row.template, row.data, input.accessibleOwners)),
      presets,
    };
  }
}
