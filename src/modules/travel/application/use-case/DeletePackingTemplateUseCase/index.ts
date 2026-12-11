import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { PackingTemplateRefInput, PackingTemplateRefSchema } from '@travel/application/dto/Packing';
import { loadWritablePackingTemplate } from '@travel/application/service/PackingTemplateAccess';
import { ITripPackingTemplateRepository } from '@travel/domain/repository';

export class DeletePackingTemplateUseCase implements UseCaseWithParams<
  PackingTemplateRefInput,
  void
> {
  constructor(
    @Inject('ITripPackingTemplateRepository')
    private readonly templates: ITripPackingTemplateRepository,
  ) {}

  async execute(params: PackingTemplateRefInput): Promise<void> {
    const input = validate(PackingTemplateRefSchema, params);
    const template = await loadWritablePackingTemplate(
      this.templates,
      input.accessibleOwners,
      input.id,
    );

    await this.templates.deleteById(template.id);
  }
}
