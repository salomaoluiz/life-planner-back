import {
  AnalysisClassLink,
  AnalysisGroupEntity,
  AnalysisQuestionInput,
  ReviewAnswerEntity,
} from '@investment/domain/entity/AnalysisEntity';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { AnalysisAnswer, AnalysisGroupKind, InvestmentAssetClass } from '@investment/domain/enum';

export interface AssetRef {
  assetClass: InvestmentAssetClass;
  id: string;
  owner: OwnerAccess['owner'];
  ownerId: string;
}
export interface GroupPatch {
  archived?: boolean;
  classes?: AnalysisClassLink[];
  kind?: AnalysisGroupKind;
  name?: string;
  questions?: AnalysisQuestionInput[];
  weight?: null | number;
}

type Access = Pick<OwnerAccess, 'owner' | 'ownerId'>;
// A review that has answer rows (matrix_total > 0), with the result stored on it.
export interface MatrixReviewRow {
  answered: number;
  byName: string;
  failed: boolean;
  note: null | string;
  reviewedOn: string;
  reviewId: string;
  score: null | number;
  total: number;
}
export interface NewAnalysisGroup {
  classes: AnalysisClassLink[];
  kind: AnalysisGroupKind;
  name: string;
  questions: { hint: null | string; text: string }[];
  weight: null | number;
}

// Spec 142. Reads take no lock; writes of one use case run in one transaction.
export type IAnalysisRepository = {
  // FR 6-7, 23: creates the groups at the end of the owner's order; optionally links the class defaults to the
  // existing active assets of the owner (same transaction).
  createGroups(
    access: Access,
    groups: NewAnalysisGroup[],
    applyDefaultsToExisting: boolean,
  ): Promise<AnalysisGroupEntity[]>;
  // Account and family deletion: groups, questions, links (answers keep no group); idempotent.
  countMatrixReviews(assetId: string): Promise<number>;
  deleteByOwner(access: Access): Promise<void>;
  findAnswers(reviewIds: string[]): Promise<ReviewAnswerEntity[]>;
  // The groups linked to the asset that are not archived, with their active questions.
  findAssetGroups(assetId: string): Promise<AnalysisGroupEntity[]>;
  findGroupById(id: string): Promise<AnalysisGroupEntity | undefined>;
  // Active questions only; `assetCount` is the number of linked assets.
  findGroups(access: Access, includeArchived: boolean): Promise<AnalysisGroupEntity[]>;
  // FR 18: the answer of the latest review that has a non-blank answer for each question id.
  findLatestAnswers(assetId: string, questionIds: string[]): Promise<Map<string, AnalysisAnswer>>;
  // Newest first, keyset: `after` is the last row of the previous page.
  findMatrixReviews(
    assetId: string,
    after: { id: string; reviewedOn: string } | undefined,
    limit: number,
  ): Promise<MatrixReviewRow[]>;
  // FR 8: replaces the links of the asset.
  replaceAssetGroups(assetId: string, groupIds: string[]): Promise<void>;
  // FR 9-10: links the default groups of the class; `dropOthers` first removes the links to groups that do not
  // include the class (class change).
  syncAssetDefaults(asset: AssetRef, dropOthers: boolean): Promise<void>;
  // FR 5-6: `removedFromAssets` counts the links dropped because a class left the group.
  updateGroup(
    id: string,
    patch: GroupPatch,
    applyDefaultToExisting: boolean,
  ): Promise<{ group: AnalysisGroupEntity; removedFromAssets: number }>;
  // Every non-archived group of the owner, in the given order.
  setOrder(access: Access, ids: string[]): Promise<void>;
};
