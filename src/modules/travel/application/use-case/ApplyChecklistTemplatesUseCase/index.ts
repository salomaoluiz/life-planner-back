import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  ApplyChecklistTemplatesInput,
  ApplyChecklistTemplatesSchema,
} from '@travel/application/dto/Checklist';
import { limitRefusal, loadWritableTrip } from '@travel/application/service/ChecklistAccess';
import { loadReadableTemplate } from '@travel/application/service/ChecklistTemplateAccess';
import { TripChecklistItemEntity } from '@travel/domain/entity/TripChecklistItemEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { MAX_CHECKLIST_ITEMS } from '@travel/domain/enum';
import {
  ITripChecklistRepository,
  ITripChecklistTemplateRepository,
  ITripRepository,
} from '@travel/domain/repository';
import {
  ApplyTemplateItem,
  ChecklistLimitError,
  expandApply,
} from '@travel/domain/service/ChecklistApply';
import { getPreset, PresetKey } from '@travel/domain/service/TripChecklistPresets';

export interface ApplyChecklistResult {
  created: number;
  items: TripChecklistItemEntity[];
  skipped: number;
  trip: TripEntity;
}

// Spec 155 FR 15, 16: presets and own templates, duplicates skipped, one transaction with the trip row locked.
export class ApplyChecklistTemplatesUseCase implements UseCaseWithParams<
  ApplyChecklistTemplatesInput,
  ApplyChecklistResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripChecklistRepository') private readonly checklist: ITripChecklistRepository,
    @Inject('ITripChecklistTemplateRepository')
    private readonly templates: ITripChecklistTemplateRepository,
  ) {}

  async execute(params: ApplyChecklistTemplatesInput): Promise<ApplyChecklistResult> {
    const input = validate(ApplyChecklistTemplatesSchema, params);
    const trip = await loadWritableTrip(this.trips, input.accessibleOwners, input.tripId);
    const sources: ApplyTemplateItem[][] = [];

    for (const entry of input.templates) {
      if ('preset' in entry) {
        sources.push(getPreset(entry.preset as PresetKey, input.locale).items);
      } else {
        const template = await loadReadableTemplate(
          this.templates,
          input.accessibleOwners,
          entry.templateId,
        );

        sources.push(template.items);
      }
    }

    return this.checklist.withTripLock(trip.id, async () => {
      const existing = await this.checklist.listByTrip(trip.id);
      const plan = this.plan(existing, sources, trip);
      const items = await this.checklist.createMany(trip.id, plan.toCreate, input.userId);

      return { created: items.length, items, skipped: plan.skipped, trip };
    });
  }

  private plan(
    existing: TripChecklistItemEntity[],
    templates: ApplyTemplateItem[][],
    trip: TripEntity,
  ) {
    try {
      return expandApply({
        existing,
        limit: MAX_CHECKLIST_ITEMS,
        templates,
        travelers: trip.travelers,
      });
    } catch (error) {
      if (error instanceof ChecklistLimitError) {
        throw limitRefusal(error);
      }

      throw error;
    }
  }
}
