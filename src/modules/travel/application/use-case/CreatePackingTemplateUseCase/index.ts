import { ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  CreatePackingTemplateInput,
  CreatePackingTemplateSchema,
} from '@travel/application/dto/Packing';
import {
  assertPackingTemplateItems,
  packingTemplateNameInUse,
} from '@travel/application/service/PackingTemplateAccess';
import { ensureOwnerWritable, tripRefusal } from '@travel/application/service/TripAccess';
import { hasOwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripPackingTemplateEntity } from '@travel/domain/entity/TripPackingTemplateEntity';
import { MAX_PACKING_TEMPLATES } from '@travel/domain/enum';
import { ITripPackingTemplateRepository } from '@travel/domain/repository';
import { checklistTitleKey } from '@travel/domain/service/ChecklistTitleKey';

// Spec 156 FR 17: unique name per owner (409), 50 per owner (422), 1 to 200 items.
export class CreatePackingTemplateUseCase implements UseCaseWithParams<
  CreatePackingTemplateInput,
  TripPackingTemplateEntity
> {
  constructor(
    @Inject('ITripPackingTemplateRepository')
    private readonly templates: ITripPackingTemplateRepository,
  ) {}

  async execute(params: CreatePackingTemplateInput): Promise<TripPackingTemplateEntity> {
    const input = validate(CreatePackingTemplateSchema, params);
    const owner = { owner: input.ownerType, ownerId: input.ownerId };

    if (!hasOwnerAccess(input.accessibleOwners, owner)) {
      throw new ForbiddenException('You cannot write to this owner');
    }

    ensureOwnerWritable(input.accessibleOwners, owner);
    assertPackingTemplateItems(input.items);

    const nameKey = checklistTitleKey(input.name);

    if (await this.templates.findByNameKey(owner, nameKey)) {
      throw packingTemplateNameInUse();
    }
    if ((await this.templates.countByOwner(owner)) >= MAX_PACKING_TEMPLATES) {
      throw tripRefusal('PACKING_TEMPLATES_LIMIT', 'The limit of packing templates was reached');
    }

    return this.templates.create({
      createdBy: input.userId,
      items: input.items,
      name: input.name.replace(/\s+/g, ' '),
      nameKey,
      ...owner,
    });
  }
}
