import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { PackingTemplateRefInput, PackingTemplateRefSchema } from '@travel/application/dto/Packing';
import { loadReadablePackingTemplate } from '@travel/application/service/PackingTemplateAccess';
import { isArchived } from '@travel/application/service/TripAccess';
import { TripPackingTemplateEntity } from '@travel/domain/entity/TripPackingTemplateEntity';
import { ITripPackingTemplateRepository } from '@travel/domain/repository';

export class GetPackingTemplateUseCase implements UseCaseWithParams<
  PackingTemplateRefInput,
  { canWrite: boolean; template: TripPackingTemplateEntity }
> {
  constructor(
    @Inject('ITripPackingTemplateRepository')
    private readonly templates: ITripPackingTemplateRepository,
  ) {}

  async execute(
    params: PackingTemplateRefInput,
  ): Promise<{ canWrite: boolean; template: TripPackingTemplateEntity }> {
    const input = validate(PackingTemplateRefSchema, params);
    const template = await loadReadablePackingTemplate(
      this.templates,
      input.accessibleOwners,
      input.id,
    );

    return { canWrite: !isArchived(input.accessibleOwners, template), template };
  }
}
