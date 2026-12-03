import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import {
  AgendaAsset,
  AgendaDates,
  DueReview,
  NewReview,
  ReviewEntity,
  ReviewSettings,
} from '@investment/domain/entity/ReviewEntity';

type Access = Pick<OwnerAccess, 'owner' | 'ownerId'>;

// What runs while the owner's agenda is locked (FR 14): reads and writes of ONE database transaction.
export type IReviewUnit = {
  // The ACTIVE assets of the owner with their agenda columns.
  agenda(): Promise<AgendaAsset[]>;
  // Assets that are no longer ACTIVE lose their date (FR 12).
  clearInactive(): Promise<void>;
  insertReview(review: NewReview): Promise<ReviewEntity>;
  saveSettings(settings: ReviewSettings): Promise<ReviewSettings>;
  setDates(dates: AgendaDates[]): Promise<void>;
  setScore(assetId: string, score: null | number): Promise<void>;
  settings(): Promise<ReviewSettings>;
};
// Spec 141. Reads take no lock; every agenda write goes through `withLock`.
export type IReviewRepository = {
  // Account and family deletion: the settings (the reviews go with their assets); idempotent.
  deleteByOwner(access: Access): Promise<void>;
  // The ACTIVE assets of the owners, one query for the assets and one for the last review dates.
  findAgenda(owners: Access[]): Promise<AgendaAsset[]>;
  // FR 20: assets of enabled owners due on or before `date`.
  findDue(owners: Access[], date: string): Promise<DueReview[]>;
  findLastReview(assetId: string): Promise<ReviewEntity | undefined>;
  // Newest first, keyset: `after` is the last row of the previous page.
  findReviews(
    assetId: string,
    after: { id: string; reviewedOn: string } | undefined,
    limit: number,
  ): Promise<ReviewEntity[]>;
  findSettings(access: Access): Promise<ReviewSettings | undefined>;
  findSettingsByOwners(owners: Access[]): Promise<Map<string, ReviewSettings>>;
  // Serializes the writers of one owner (the settings row is locked FOR UPDATE).
  withLock<T>(access: Access, work: (unit: IReviewUnit) => Promise<T>): Promise<T>;
};
