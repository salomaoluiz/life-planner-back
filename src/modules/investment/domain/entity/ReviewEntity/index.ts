import { NewReviewAnswer, ReviewMatrix } from '@investment/domain/entity/AnalysisEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 141: one active asset of an owner in the review agenda. Dates are `YYYY-MM-DD`.
export interface AgendaAsset {
  assetClass: string;
  assetId: string;
  enteredAgendaOn: null | string;
  lastReviewedOn: null | string;
  name: string;
  nextReviewOn: null | string;
  owner: OwnerType;
  ownerId: string;
  postponedAt: Date | null;
  postponedFromOn: null | string;
  ticker: null | string;
}
// `undefined` keeps the column, `null` clears it.
export interface AgendaDates {
  assetId: string;
  enteredAgendaOn?: null | string;
  nextReviewOn: null | string;
  postponedAt?: Date | null;
  postponedFromOn?: null | string;
}
export interface DueReview {
  assetId: string;
  name: string;
  nextReviewOn: string;
  owner: OwnerType;
  ownerId: string;
  ticker: null | string;
}
export interface NewReview {
  answers?: NewReviewAnswer[];
  assetId: string;
  byName: string;
  byUserId: null | string;
  // Spec 142 FR 16: recomputed from the stored answers, never from the client.
  matrix?: null | ReviewMatrix;
  note: null | string;
  reviewedOn: string;
  snapshot: ReviewSnapshot;
}
// Immutable; spec 142 links its matrix answers to `id`.
export interface ReviewEntity {
  assetId: string;
  byName: string;
  byUserId: null | string;
  createdAt: Date;
  id: string;
  matrix: null | ReviewMatrix;
  note: null | string;
  reviewedOn: string;
  snapshot: ReviewSnapshot;
}
export interface ReviewSettings {
  enabled: boolean;
  windowMonths: number;
}
// FR 15: the asset numbers at the moment of the review, in BRL cents (the price in the asset currency).
export interface ReviewSnapshot {
  costCents: number;
  currency: string;
  currentValueCents: number;
  portfolioBp: null | number;
  quantity: null | string;
  quoteAsOf: Date | null;
  resultBp: null | number;
  score: null | number;
  unitPriceCents: null | number;
}

export const DEFAULT_REVIEW_SETTINGS: ReviewSettings = { enabled: false, windowMonths: 6 };
