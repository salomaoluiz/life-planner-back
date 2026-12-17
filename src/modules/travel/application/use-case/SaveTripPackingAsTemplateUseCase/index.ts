import { ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  SavePackingAsTemplateInput,
  SavePackingAsTemplateSchema,
} from '@travel/application/dto/Packing';
import {
  assertPackingTemplateItems,
  packingTemplateNameInUse,
} from '@travel/application/service/PackingTemplateAccess';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { hasOwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripPackingTemplateEntity } from '@travel/domain/entity/TripPackingTemplateEntity';
import { MAX_PACKING_TEMPLATES } from '@travel/domain/enum';
import {
  ITripPackingRepository,
  ITripPackingTemplateRepository,
  ITripRepository,
} from '@travel/domain/repository';
import { checklistTitleKey } from '@travel/domain/service/ChecklistTitleKey';
import { packingTemplateFromTrip } from '@travel/domain/service/PackingTemplateFromTrip';

// Spec 156 FR 18: every item of the trip (packed or not) without traveler, packed or to-buy state; the same item of
// several travelers becomes one `perTraveler` item. Reading the trip is enough (it only reads).
export class SaveTripPackingAsTemplateUseCase implements UseCaseWithParams<
  SavePackingAsTemplateInput,
  TripPackingTemplateEntity
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPackingRepository') private readonly packing: ITripPackingRepository,
    @Inject('ITripPackingTemplateRepository')
    private readonly templates: ITripPackingTemplateRepository,
  ) {}

  async execute(params: SavePackingAsTemplateInput): Promise<TripPackingTemplateEntity> {
    const input = validate(SavePackingAsTemplateSchema, params);
    const owner = { owner: input.ownerType, ownerId: input.ownerId };
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId),
    );

    if (!hasOwnerAccess(input.accessibleOwners, owner)) {
      throw new ForbiddenException('You cannot write to this owner');
    }

    ensureOwnerWritable(input.accessibleOwners, owner);

    const items = packingTemplateFromTrip(await this.packing.listByTrip(trip.id));

    assertPackingTemplateItems(items);

    const nameKey = checklistTitleKey(input.name);

    if (await this.templates.findByNameKey(owner, nameKey)) {
      throw packingTemplateNameInUse();
    }
    if ((await this.templates.countByOwner(owner)) >= MAX_PACKING_TEMPLATES) {
      throw tripRefusal('PACKING_TEMPLATES_LIMIT', 'The limit of packing templates was reached');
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
