import { ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  CreateChecklistTemplateInput,
  CreateChecklistTemplateSchema,
} from '@travel/application/dto/Checklist';
import {
  assertTemplateItems,
  templateNameInUse,
} from '@travel/application/service/ChecklistTemplateAccess';
import { ensureOwnerWritable, tripRefusal } from '@travel/application/service/TripAccess';
import { hasOwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripChecklistTemplateEntity } from '@travel/domain/entity/TripChecklistTemplateEntity';
import { MAX_CHECKLIST_TEMPLATES } from '@travel/domain/enum';
import { ITripChecklistTemplateRepository } from '@travel/domain/repository';
import { checklistTitleKey } from '@travel/domain/service/ChecklistTitleKey';

// Spec 155 FR 12: unique name per owner (409), 50 per owner (422), 1 to 100 items.
export class CreateChecklistTemplateUseCase implements UseCaseWithParams<
  CreateChecklistTemplateInput,
  TripChecklistTemplateEntity
> {
  constructor(
    @Inject('ITripChecklistTemplateRepository')
    private readonly templates: ITripChecklistTemplateRepository,
  ) {}

  async execute(params: CreateChecklistTemplateInput): Promise<TripChecklistTemplateEntity> {
    const input = validate(CreateChecklistTemplateSchema, params);
    const owner = { owner: input.ownerType, ownerId: input.ownerId };

    if (!hasOwnerAccess(input.accessibleOwners, owner)) {
      throw new ForbiddenException('You cannot write to this owner');
    }

    ensureOwnerWritable(input.accessibleOwners, owner);
    assertTemplateItems(input.items);

    const nameKey = checklistTitleKey(input.name);

    if (await this.templates.findByNameKey(owner, nameKey)) {
      throw templateNameInUse();
    }
    if ((await this.templates.countByOwner(owner)) >= MAX_CHECKLIST_TEMPLATES) {
      throw tripRefusal(
        'CHECKLIST_TEMPLATES_LIMIT',
        'The limit of checklist templates was reached',
      );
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
