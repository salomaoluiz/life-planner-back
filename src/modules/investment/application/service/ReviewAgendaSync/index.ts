import { Inject, Injectable } from '@nestjs/common';

import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { IReviewRepository } from '@investment/domain/repository';
import {
  dailyCapacity,
  placeInLargestGap,
  windowDays,
} from '@investment/domain/service/ReviewSchedule';

// Spec 141 FR 11-12: keeps the agenda of an owner in step with its assets after a write (create, reactivate, archive,
// conversion, owner change). Idempotent: active assets without a date enter by the largest-gap rule, assets that are no
// longer active lose their date. Nothing happens (one read) while the owner has reviews off.
@Injectable()
export class ReviewAgendaSync {
  constructor(@Inject('IReviewRepository') private readonly reviews: IReviewRepository) {}

  async reconcile(access: Pick<OwnerAccess, 'owner' | 'ownerId'>, today: string): Promise<void> {
    const settings = await this.reviews.findSettings(access);

    if (!settings?.enabled) {
      return;
    }

    await this.reviews.withLock(access, async (unit) => {
      await unit.clearInactive();

      const agenda = await unit.agenda();
      const missing = agenda.filter((asset) => asset.nextReviewOn === null);

      if (missing.length === 0) {
        return;
      }

      const window = windowDays(today, settings.windowMonths);
      const taken = agenda.flatMap((asset) => (asset.nextReviewOn ? [asset.nextReviewOn] : []));
      const capacity = dailyCapacity(agenda.length, window);

      await unit.setDates(
        missing.map((asset) => {
          const date = placeInLargestGap(today, window, taken, capacity);

          taken.push(date);

          return {
            assetId: asset.assetId,
            enteredAgendaOn: today,
            nextReviewOn: date,
            postponedAt: null,
            postponedFromOn: null,
          };
        }),
      );
    });
  }
}

export function reviewSeed(
  access: Pick<OwnerAccess, 'ownerId'>,
  today: string,
  extra = '',
): string {
  return `${access.ownerId}:${today}:${extra}`;
}
