import { InvestmentAssetReview, InvestmentReviewSettings, OwnerType } from '@db/client';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';

export interface AgendaRow {
  assetClass: string;
  assetId: string;
  enteredAgendaOn: Date | null;
  lastReviewedOn: Date | null;
  name: string;
  nextReviewOn: Date | null;
  owner: OwnerType;
  ownerId: string;
  postponedAt: Date | null;
  postponedFromOn: Date | null;
  ticker: null | string;
}
export interface DueRow {
  assetId: string;
  name: string;
  nextReviewOn: Date;
  owner: OwnerType;
  ownerId: string;
  ticker: null | string;
}
export type IReviewDatasource = {
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<void>;
  findAgenda(owners: Access[]): Promise<AgendaRow[]>;
  findDue(owners: Access[], date: Date): Promise<DueRow[]>;
  findLastReview(assetId: string): Promise<InvestmentAssetReview | null>;
  findReviews(
    assetId: string,
    after: { id: string; reviewedOn: Date } | undefined,
    limit: number,
  ): Promise<InvestmentAssetReview[]>;
  findSettings(owner: OwnerType, ownerId: string): Promise<InvestmentReviewSettings | null>;
  findSettingsByOwners(owners: Access[]): Promise<InvestmentReviewSettings[]>;
  withLock<T>(
    owner: OwnerType,
    ownerId: string,
    work: (unit: IReviewUnitDatasource) => Promise<T>,
  ): Promise<T>;
};
export type IReviewUnitDatasource = {
  agenda(): Promise<AgendaRow[]>;
  clearInactive(): Promise<void>;
  insertReview(row: NewReviewRow): Promise<InvestmentAssetReview>;
  saveSettings(enabled: boolean, windowMonths: number): Promise<InvestmentReviewSettings>;
  setDates(
    dates: {
      assetId: string;
      enteredAgendaOn?: Date | null;
      nextReviewOn: Date | null;
      postponedAt?: Date | null;
      postponedFromOn?: Date | null;
    }[],
  ): Promise<void>;
  setScore(assetId: string, score: null | number): Promise<void>;
  settings(): Promise<InvestmentReviewSettings | null>;
};
export interface NewReviewAnswerRow {
  answer: 'NO' | 'UNKNOWN' | 'YES' | null;
  group_id: null | string;
  group_kind: 'ELIMINATORY' | 'WEIGHTED';
  group_name: string;
  group_position: number;
  group_weight: null | number;
  question_hint: null | string;
  question_id: null | string;
  question_position: number;
  question_text: string;
}
export interface NewReviewRow {
  // Spec 142: written in the same statement block as the review.
  answers?: NewReviewAnswerRow[];
  asset_id: string;
  cost_cents: number;
  currency: string;
  current_value_cents: number;
  matrix_answered?: null | number;
  matrix_failed?: boolean | null;
  matrix_score?: null | number;
  matrix_total?: null | number;
  note: null | string;
  portfolio_bp: null | number;
  quantity: null | string;
  quote_as_of: Date | null;
  result_bp: null | number;
  reviewed_by_name: string;
  reviewed_by_user_id: null | string;
  reviewed_on: Date;
  score: null | number;
  unit_price_cents: null | number;
}

type Access = Pick<OwnerAccess, 'owner' | 'ownerId'>;
