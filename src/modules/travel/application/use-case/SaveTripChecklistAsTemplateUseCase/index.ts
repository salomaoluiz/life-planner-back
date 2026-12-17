import { ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  SaveChecklistAsTemplateInput,
  SaveChecklistAsTemplateSchema,
} from '@travel/application/dto/Checklist';
import {
  assertTemplateItems,
  templateNameInUse,
} from '@travel/application/service/ChecklistTemplateAccess';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { hasOwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripChecklistTemplateEntity } from '@travel/domain/entity/TripChecklistTemplateEntity';
import { MAX_CHECKLIST_TEMPLATES } from '@travel/domain/enum';
import {
  ITripChecklistRepository,
  ITripChecklistTemplateRepository,
  ITripRepository,
} from '@travel/domain/repository';
import { templateFromTrip } from '@travel/domain/service/ChecklistTemplateFromTrip';
import { checklistTitleKey } from '@travel/domain/service/ChecklistTitleKey';

// Spec 155 FR 13: every item of the trip (done or not) without responsible or done; the same item of several
// travelers becomes one `perTraveler` item. Reading the trip is enough (it only reads).
export class SaveTripChecklistAsTemplateUseCase implements UseCaseWithParams<
  SaveChecklistAsTemplateInput,
  TripChecklistTemplateEntity
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripChecklistRepository') private readonly checklist: ITripChecklistRepository,
    @Inject('ITripChecklistTemplateRepository')
    private readonly templates: ITripChecklistTemplateRepository,
  ) {}

  async execute(params: SaveChecklistAsTemplateInput): Promise<TripChecklistTemplateEntity> {
    const input = validate(SaveChecklistAsTemplateSchema, params);
    const owner = { owner: input.ownerType, ownerId: input.ownerId };
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId),
    );

    if (!hasOwnerAccess(input.accessibleOwners, owner)) {
      throw new ForbiddenException('You cannot write to this owner');
    }

    ensureOwnerWritable(input.accessibleOwners, owner);

    const items = templateFromTrip(await this.checklist.listByTrip(trip.id));

    assertTemplateItems(items);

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
      items,
      name: input.name.replace(/\s+/g, ' '),
      nameKey,
      ...owner,
    });
  }
}
