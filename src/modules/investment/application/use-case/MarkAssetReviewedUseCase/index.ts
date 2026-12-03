import { Inject, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import {
  MarkAssetReviewedInput,
  MarkAssetReviewedSchema,
} from '@investment/application/dto/Review';
import { ensureOwnerWritable } from '@investment/application/service/OwnerWritable';
import { QuoteContextLoader } from '@investment/application/service/QuoteContext';
import { reviewSeed } from '@investment/application/service/ReviewAgendaSync';
import { toReviewNumbers } from '@investment/application/service/ReviewNumbers';
import { hasOwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { ReviewEntity } from '@investment/domain/entity/ReviewEntity';
import { InvestmentAssetStatus } from '@investment/domain/enum';
import { IInvestmentRepository, IReviewRepository } from '@investment/domain/repository';
import { normalizeReviewNote, REVIEW_NOTE_MAX } from '@investment/domain/service/ReviewNotes';
import {
  dailyCapacity,
  makeRandom,
  nextAfterReview,
  windowDays,
} from '@investment/domain/service/ReviewSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export const REVIEW_NOT_ENABLED_CODE = 'REVIEW_NOT_ENABLED';
export const ASSET_NOT_ACTIVE_CODE = 'ASSET_NOT_ACTIVE';
export const NOTES_TOO_LONG_CODE = 'NOTES_TOO_LONG';

export interface MarkAssetReviewedResult {
  nextReviewOn: string;
  review: ReviewEntity;
}

// Spec 141 FR 9, 15-16: stores the review with the snapshot of the asset and draws the next date (counted from the
// review day) in the same transaction that locks the agenda of the owner; an optional score updates the asset.
export class MarkAssetReviewedUseCase implements UseCaseWithParams<
  MarkAssetReviewedInput,
  MarkAssetReviewedResult
> {
  constructor(
    @Inject('IInvestmentRepository') private readonly investment: IInvestmentRepository,
    @Inject('IReviewRepository') private readonly reviews: IReviewRepository,
    private readonly quotes: QuoteContextLoader,
  ) {}

  async execute(params: MarkAssetReviewedInput): Promise<MarkAssetReviewedResult> {
    const input = validate(MarkAssetReviewedSchema, params);
    const asset = await this.investment.findAssetById(input.id);

    if (!asset || !hasOwnerAccess(input.accessibleOwners, asset)) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, asset);

    const owner = { owner: asset.owner, ownerId: asset.ownerId };
    const settings = await this.reviews.findSettings(owner);

    if (!settings?.enabled) {
      throw refusal(REVIEW_NOT_ENABLED_CODE, 'Reviews are off for this owner');
    }
    if (asset.status !== InvestmentAssetStatus.ACTIVE) {
      throw refusal(ASSET_NOT_ACTIVE_CODE, 'Only active assets are reviewed');
    }

    const note = normalizeReviewNote(input.note);

    if (note && note.length > REVIEW_NOTE_MAX) {
      throw refusal(NOTES_TOO_LONG_CODE, `The note has at most ${REVIEW_NOTE_MAX} characters`);
    }

    const rows = await this.investment.findAssetsByOwners([owner], InvestmentAssetStatus.ACTIVE);
    const numbers = toReviewNumbers(rows, await this.quotes.load(rows)).assets.get(asset.id);

    if (!numbers) {
      throw refusal(ASSET_NOT_ACTIVE_CODE, 'Only active assets are reviewed');
    }

    const score = input.score === undefined ? numbers.snapshot.score : input.score;

    return this.reviews.withLock(owner, async (unit) => {
      const agenda = await unit.agenda();
      const mine = agenda.find((item) => item.assetId === asset.id);

      if (!mine || mine.nextReviewOn === null) {
        throw refusal(REVIEW_NOT_ENABLED_CODE, 'This asset is not in the review agenda');
      }

      const window = windowDays(input.today, settings.windowMonths);
      const taken = agenda.flatMap((item) =>
        item.assetId !== asset.id && item.nextReviewOn ? [item.nextReviewOn] : [],
      );
      const nextReviewOn = nextAfterReview(
        input.today,
        window,
        taken,
        makeRandom(reviewSeed(owner, input.today, asset.id)),
        dailyCapacity(agenda.length, window),
      );

      if (input.score !== undefined && input.score !== asset.score) {
        await unit.setScore(asset.id, input.score);
      }

      const review = await unit.insertReview({
        assetId: asset.id,
        byName: input.reviewerName,
        byUserId: input.reviewerId,
        note,
        reviewedOn: input.today,
        snapshot: { ...numbers.snapshot, score },
      });

      await unit.setDates([
        { assetId: asset.id, nextReviewOn, postponedAt: null, postponedFromOn: null },
      ]);

      return { nextReviewOn, review };
    });
  }
}

function refusal(code: string, message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message });
}
