import { Inject, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import {
  MarkAssetReviewedInput,
  MarkAssetReviewedSchema,
} from '@investment/application/dto/Review';
import { matrixRefusal } from '@investment/application/service/AnalysisAccess';
import { ensureOwnerWritable } from '@investment/application/service/OwnerWritable';
import { QuoteContextLoader } from '@investment/application/service/QuoteContext';
import { reviewSeed } from '@investment/application/service/ReviewAgendaSync';
import { toReviewNumbers } from '@investment/application/service/ReviewNumbers';
import { MatrixResult, NewReviewAnswer } from '@investment/domain/entity/AnalysisEntity';
import { hasOwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { ReviewEntity } from '@investment/domain/entity/ReviewEntity';
import { InvestmentAssetStatus } from '@investment/domain/enum';
import {
  IAnalysisRepository,
  IInvestmentRepository,
  IReviewRepository,
} from '@investment/domain/repository';
import { MATRIX_QUESTION_NOT_LINKED } from '@investment/domain/service/AnalysisGroupRules';
import { computeMatrix } from '@investment/domain/service/MatrixScore';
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
export const MATRIX_ANSWERS_INCOMPLETE_CODE = 'MATRIX_ANSWERS_INCOMPLETE';

export interface MarkAssetReviewedResult {
  // Spec 142: recomputed from the stored answers; null when the asset has no linked group.
  matrix: MatrixResult | null;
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
    @Inject('IAnalysisRepository') private readonly analysis: IAnalysisRepository,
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

    const answerRows = await this.answerRows(asset.id, input.answers ?? []);

    // Spec 170 FR 10: every question needs an answer (UNKNOWN counts); checked before scoring, so a blank wins over an
    // eliminatory No. Uses the rows already built, no extra query.
    const missing = answerRows
      .filter((row) => row.answer === null)
      .sort((a, b) => a.groupPosition - b.groupPosition || a.questionPosition - b.questionPosition)
      .map((row) => row.questionId);

    if (missing.length > 0) {
      throw new UnprocessableEntityException({
        code: MATRIX_ANSWERS_INCOMPLETE_CODE,
        details: { missing },
        message: 'Answer every question to mark the asset as reviewed',
      });
    }

    const matrix = answerRows.length > 0 ? computeMatrix(answerRows) : null;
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
        answers: answerRows,
        assetId: asset.id,
        byName: input.reviewerName,
        byUserId: input.reviewerId,
        matrix: matrix
          ? {
              answered: matrix.answered,
              failed: matrix.failed,
              score: matrix.score,
              total: matrix.total,
            }
          : null,
        note,
        reviewedOn: input.today,
        snapshot: { ...numbers.snapshot, score },
      });

      await unit.setDates([
        { assetId: asset.id, nextReviewOn, postponedAt: null, postponedFromOn: null },
      ]);

      return { matrix, nextReviewOn, review };
    });
  }

  // FR 16: one row per active question of the groups linked to the asset now (blank when missing in the request), each
  // with the snapshot of its question and group. An answer for any other question refuses the whole review (422).
  private async answerRows(
    assetId: string,
    answers: { answer: NewReviewAnswer['answer']; questionId: string }[],
  ): Promise<NewReviewAnswer[]> {
    const groups = await this.analysis.findAssetGroups(assetId);
    const valid = new Set(
      groups.flatMap((group) => group.questions.map((question) => question.id)),
    );

    if (answers.some((item) => !valid.has(item.questionId))) {
      throw matrixRefusal(
        MATRIX_QUESTION_NOT_LINKED,
        'An answer is for a question not linked to this asset',
      );
    }

    const byQuestion = new Map(answers.map((item) => [item.questionId, item.answer]));

    return groups.flatMap((group) =>
      group.questions.map((question) => ({
        answer: byQuestion.get(question.id) ?? null,
        groupId: group.id,
        groupKind: group.kind,
        groupName: group.name,
        groupPosition: group.position,
        groupWeight: group.weight,
        questionHint: question.hint,
        questionId: question.id,
        questionPosition: question.position,
        questionText: question.text,
      })),
    );
  }
}

function refusal(code: string, message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message });
}
