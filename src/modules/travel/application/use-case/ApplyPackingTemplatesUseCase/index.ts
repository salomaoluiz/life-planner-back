import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  ApplyPackingTemplatesInput,
  ApplyPackingTemplatesSchema,
} from '@travel/application/dto/Packing';
import {
  assertTraveler,
  loadWritableTrip,
  packingLimitRefusal,
} from '@travel/application/service/PackingAccess';
import { loadReadablePackingTemplate } from '@travel/application/service/PackingTemplateAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripPackingItemEntity } from '@travel/domain/entity/TripPackingItemEntity';
import { MAX_PACKING_ITEMS } from '@travel/domain/enum';
import {
  ITripPackingRepository,
  ITripPackingTemplateRepository,
  ITripRepository,
} from '@travel/domain/repository';
import {
  ApplyPackingItem,
  expandPackingApply,
  PackingLimitError,
} from '@travel/domain/service/PackingApply';
import { getPackingPreset, PackingPresetKeyName } from '@travel/domain/service/PackingPresets';

export interface ApplyPackingResult {
  created: number;
  items: TripPackingItemEntity[];
  skipped: number;
  trip: TripEntity;
}

// Spec 156 FR 20, 21: the preset and/or own templates for a target, duplicates skipped, one transaction with the trip
// row locked and one multi-row insert; the limit counts what will be created after the skips.
export class ApplyPackingTemplatesUseCase implements UseCaseWithParams<
  ApplyPackingTemplatesInput,
  ApplyPackingResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPackingRepository') private readonly packing: ITripPackingRepository,
    @Inject('ITripPackingTemplateRepository')
    private readonly templates: ITripPackingTemplateRepository,
  ) {}

  async execute(params: ApplyPackingTemplatesInput): Promise<ApplyPackingResult> {
    const input = validate(ApplyPackingTemplatesSchema, params);
    const trip = await loadWritableTrip(this.trips, input.accessibleOwners, input.tripId);

    assertTraveler(trip, input.travelerId);

    const sources: ApplyPackingItem[][] = [];

    for (const entry of input.templates) {
      if ('preset' in entry) {
        sources.push(
          getPackingPreset(entry.preset as PackingPresetKeyName, input.locale).items.map(
            (item) => ({ ...item, perTraveler: false }),
          ),
        );
      } else {
        const template = await loadReadablePackingTemplate(
          this.templates,
          input.accessibleOwners,
          entry.templateId,
        );

        sources.push(template.items);
      }
    }

    return this.packing.withTripLock(trip.id, async () => {
      const existing = await this.packing.listByTrip(trip.id);
      const plan = this.plan(existing, sources, trip, input.travelerId ?? null);
      const items = await this.packing.createMany(trip.id, plan.toCreate, input.userId);

      return { created: items.length, items, skipped: plan.skipped, trip };
    });
  }

  private plan(
    existing: TripPackingItemEntity[],
    templates: ApplyPackingItem[][],
    trip: TripEntity,
    target: null | string,
  ) {
    try {
      return expandPackingApply({
        existing,
        limit: MAX_PACKING_ITEMS,
        target,
        templates,
        travelers: trip.travelers,
      });
    } catch (error) {
      if (error instanceof PackingLimitError) {
        throw packingLimitRefusal(error);
      }

      throw error;
    }
  }
}
