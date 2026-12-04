import { Inject, Injectable } from '@nestjs/common';

import { InvestmentAssetReview } from '@db/client';
import { InvestmentMapper } from '@investment/data/datasource/mapper/InvestmentMapper';
import {
  AgendaRow,
  IReviewDatasource,
} from '@investment/data/repository/datasource/IReviewDatasource';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import {
  AgendaAsset,
  DEFAULT_REVIEW_SETTINGS,
  ReviewEntity,
  ReviewSettings,
} from '@investment/domain/entity/ReviewEntity';
import { IReviewRepository, IReviewUnit } from '@investment/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

type Access = Pick<OwnerAccess, 'owner' | 'ownerId'>;

function toAgenda(row: AgendaRow): AgendaAsset {
  return {
    assetClass: row.assetClass,
    assetId: row.assetId,
    enteredAgendaOn: toDay(row.enteredAgendaOn),
    lastReviewedOn: toDay(row.lastReviewedOn),
    name: row.name,
    nextReviewOn: toDay(row.nextReviewOn),
    owner: OwnerType[row.owner],
    ownerId: row.ownerId,
    postponedAt: row.postponedAt,
    postponedFromOn: toDay(row.postponedFromOn),
    ticker: row.ticker,
  };
}
function toDate(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}
function toDay(value: Date | null): null | string {
  return value ? InvestmentMapper.toCalendarDate(value) : null;
}
function toReview(row: InvestmentAssetReview): ReviewEntity {
  return {
    assetId: row.asset_id,
    byName: row.reviewed_by_name,
    byUserId: row.reviewed_by_user_id,
    createdAt: row.created_at,
    id: row.id,
    matrix:
      row.matrix_total === null
        ? null
        : {
            answered: row.matrix_answered ?? 0,
            failed: row.matrix_failed ?? false,
            score: row.matrix_score,
            total: row.matrix_total,
          },
    note: row.note,
    reviewedOn: InvestmentMapper.toCalendarDate(row.reviewed_on),
    snapshot: {
      costCents: Number(row.cost_cents),
      currency: row.currency,
      currentValueCents: Number(row.current_value_cents),
      portfolioBp: row.portfolio_bp,
      quantity: row.quantity ? row.quantity.toFixed(8) : null,
      quoteAsOf: row.quote_as_of,
      resultBp: row.result_bp,
      score: row.score,
      unitPriceCents: row.unit_price_cents === null ? null : Number(row.unit_price_cents),
    },
  };
}
function toSettings(row: { enabled: boolean; window_months: number }): ReviewSettings {
  return { enabled: row.enabled, windowMonths: row.window_months };
}

@Injectable()
export class ReviewRepository implements IReviewRepository {
  constructor(
    @Inject('IReviewDatasource')
    private readonly datasource: IReviewDatasource,
  ) {}

  async deleteByOwner(access: Access): Promise<void> {
    await this.datasource.deleteByOwner(access.owner, access.ownerId);
  }

  async findAgenda(owners: Access[]): Promise<AgendaAsset[]> {
    return (await this.datasource.findAgenda(owners)).map(toAgenda);
  }

  async findDue(owners: Access[], date: string) {
    const rows = await this.datasource.findDue(owners, toDate(date));

    return rows.map((row) => ({
      ...row,
      nextReviewOn: InvestmentMapper.toCalendarDate(row.nextReviewOn),
      owner: OwnerType[row.owner],
    }));
  }

  async findLastReview(assetId: string): Promise<ReviewEntity | undefined> {
    const row = await this.datasource.findLastReview(assetId);

    return row ? toReview(row) : undefined;
  }

  async findReviews(
    assetId: string,
    after: { id: string; reviewedOn: string } | undefined,
    limit: number,
  ): Promise<ReviewEntity[]> {
    const rows = await this.datasource.findReviews(
      assetId,
      after ? { id: after.id, reviewedOn: toDate(after.reviewedOn) } : undefined,
      limit,
    );

    return rows.map(toReview);
  }

  async findSettings(access: Access): Promise<ReviewSettings | undefined> {
    const row = await this.datasource.findSettings(access.owner, access.ownerId);

    return row ? toSettings(row) : undefined;
  }

  async findSettingsByOwners(owners: Access[]): Promise<Map<string, ReviewSettings>> {
    const rows = await this.datasource.findSettingsByOwners(owners);

    return new Map(rows.map((row) => [row.owner_id, toSettings(row)]));
  }

  async withLock<T>(access: Access, work: (unit: IReviewUnit) => Promise<T>): Promise<T> {
    return this.datasource.withLock(access.owner, access.ownerId, async (unit) =>
      work({
        agenda: async () => (await unit.agenda()).map(toAgenda),
        clearInactive: async () => unit.clearInactive(),
        insertReview: async (review) =>
          toReview(
            await unit.insertReview({
              answers: review.answers?.map((answer) => ({
                answer: answer.answer,
                group_id: answer.groupId,
                group_kind: answer.groupKind,
                group_name: answer.groupName,
                group_position: answer.groupPosition,
                group_weight: answer.groupWeight,
                question_hint: answer.questionHint,
                question_id: answer.questionId,
                question_position: answer.questionPosition,
                question_text: answer.questionText,
              })),
              asset_id: review.assetId,
              cost_cents: review.snapshot.costCents,
              currency: review.snapshot.currency,
              current_value_cents: review.snapshot.currentValueCents,
              matrix_answered: review.matrix?.answered ?? null,
              matrix_failed: review.matrix?.failed ?? null,
              matrix_score: review.matrix?.score ?? null,
              matrix_total: review.matrix?.total ?? null,
              note: review.note,
              portfolio_bp: review.snapshot.portfolioBp,
              quantity: review.snapshot.quantity,
              quote_as_of: review.snapshot.quoteAsOf,
              result_bp: review.snapshot.resultBp,
              reviewed_by_name: review.byName,
              reviewed_by_user_id: review.byUserId,
              reviewed_on: toDate(review.reviewedOn),
              score: review.snapshot.score,
              unit_price_cents: review.snapshot.unitPriceCents,
            }),
          ),
        saveSettings: async (settings) =>
          toSettings(await unit.saveSettings(settings.enabled, settings.windowMonths)),
        setDates: async (dates) =>
          unit.setDates(
            dates.map((date) => ({
              assetId: date.assetId,
              enteredAgendaOn:
                date.enteredAgendaOn === undefined || date.enteredAgendaOn === null
                  ? date.enteredAgendaOn
                  : toDate(date.enteredAgendaOn),
              nextReviewOn: date.nextReviewOn === null ? null : toDate(date.nextReviewOn),
              postponedAt: date.postponedAt,
              postponedFromOn:
                date.postponedFromOn === undefined || date.postponedFromOn === null
                  ? date.postponedFromOn
                  : toDate(date.postponedFromOn),
            })),
          ),
        setScore: async (assetId, score) => unit.setScore(assetId, score),
        settings: async () => {
          const row = await unit.settings();

          return row ? toSettings(row) : DEFAULT_REVIEW_SETTINGS;
        },
      }),
    );
  }
}
