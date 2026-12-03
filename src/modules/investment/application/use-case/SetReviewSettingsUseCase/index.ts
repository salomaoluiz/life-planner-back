import { Inject } from '@nestjs/common';

import {
  SetReviewSettingsInput,
  SetReviewSettingsSchema,
} from '@investment/application/dto/Review';
import { resolveOwner } from '@investment/application/service/AllocationAssets';
import { ensureOwnerWritable } from '@investment/application/service/OwnerWritable';
import { reviewSeed } from '@investment/application/service/ReviewAgendaSync';
import { AgendaAsset, AgendaDates } from '@investment/domain/entity/ReviewEntity';
import { IReviewRepository } from '@investment/domain/repository';
import { countAgenda, ReviewCounts } from '@investment/domain/service/ReviewDue';
import {
  dailyCapacity,
  initialSpread,
  makeRandom,
  placeInLargestGap,
  respread,
  windowDays,
} from '@investment/domain/service/ReviewSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface ReviewSettingsResult {
  counts: ReviewCounts;
  settings: { enabled: boolean; ownerId: string; windowMonths: number };
}

const CLEARED = {
  enteredAgendaOn: null,
  nextReviewOn: null,
  postponedAt: null,
  postponedFromOn: null,
} as const;

// Spec 141 FR 1-3: turning on spreads every active asset over the window, turning off clears the dates (the reviews
// stay), a new window re-spreads only the dates after today in their current order.
export class SetReviewSettingsUseCase implements UseCaseWithParams<
  SetReviewSettingsInput,
  ReviewSettingsResult
> {
  constructor(@Inject('IReviewRepository') private readonly reviews: IReviewRepository) {}

  async execute(params: SetReviewSettingsInput): Promise<ReviewSettingsResult> {
    const input = validate(SetReviewSettingsSchema, params);
    const owner = resolveOwner(input.accessibleOwners, input.ownerId);

    ensureOwnerWritable(input.accessibleOwners, owner);

    return this.reviews.withLock(owner, async (unit) => {
      const previous = await unit.settings();
      const saved = await unit.saveSettings({
        enabled: input.enabled,
        windowMonths: input.windowMonths,
      });

      await unit.clearInactive();

      const agenda = await unit.agenda();
      const dates = this.plan(agenda, previous, saved, input, owner.ownerId);

      await unit.setDates(dates);

      const final = new Map(agenda.map((asset) => [asset.assetId, asset.nextReviewOn]));

      dates.forEach((date) => final.set(date.assetId, date.nextReviewOn));

      return {
        counts: countAgenda(
          agenda.flatMap((asset) => {
            const nextReviewOn = final.get(asset.assetId);

            return nextReviewOn ? [{ lastReviewedOn: asset.lastReviewedOn, nextReviewOn }] : [];
          }),
          input.today,
        ),
        settings: {
          enabled: saved.enabled,
          ownerId: owner.ownerId,
          windowMonths: saved.windowMonths,
        },
      };
    });
  }

  private plan(
    agenda: AgendaAsset[],
    previous: { enabled: boolean; windowMonths: number },
    saved: { enabled: boolean; windowMonths: number },
    input: { today: string },
    ownerId: string,
  ): AgendaDates[] {
    const { today } = input;
    const window = windowDays(today, saved.windowMonths);
    const random = makeRandom(reviewSeed({ ownerId }, today));
    const entered = { enteredAgendaOn: today, postponedAt: null, postponedFromOn: null };

    if (!saved.enabled) {
      return agenda
        .filter((asset) => asset.nextReviewOn !== null)
        .map((asset) => ({ assetId: asset.assetId, ...CLEARED }));
    }
    if (!previous.enabled) {
      return initialSpread(
        agenda.map((asset) => asset.assetId),
        today,
        window,
        random,
      ).map((entry) => ({ assetId: entry.assetId, nextReviewOn: entry.date, ...entered }));
    }

    const future = agenda.filter((asset) => asset.nextReviewOn && asset.nextReviewOn > today);
    const kept = agenda.flatMap((asset) =>
      asset.nextReviewOn && asset.nextReviewOn <= today ? [asset.nextReviewOn] : [],
    );
    const dates: AgendaDates[] =
      previous.windowMonths === saved.windowMonths
        ? []
        : respread(
            future.map((asset) => ({
              assetId: asset.assetId,
              nextReviewOn: asset.nextReviewOn ?? today,
            })),
            kept,
            today,
            window,
            random,
          ).map((entry) => ({ assetId: entry.assetId, nextReviewOn: entry.date }));
    const taken = [...kept, ...dates.map((date) => date.nextReviewOn ?? today)];

    // An active asset that has no date yet (it joined while reviews were on) enters by the largest gap.
    for (const asset of agenda.filter((candidate) => candidate.nextReviewOn === null)) {
      const date = placeInLargestGap(today, window, taken, dailyCapacity(agenda.length, window));

      taken.push(date);
      dates.push({ assetId: asset.assetId, nextReviewOn: date, ...entered });
    }

    return dates;
  }
}
