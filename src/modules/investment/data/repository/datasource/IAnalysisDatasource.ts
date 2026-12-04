import {
  AnalysisAnswer,
  AnalysisGroupKind,
  InvestmentAssetClass,
  OwnerType,
  Prisma,
} from '@db/client';

export const GROUP_INCLUDE = {
  _count: { select: { asset_links: true } },
  classes: true,
  questions: { orderBy: { position: 'asc' }, where: { archived_at: null } },
} satisfies Prisma.InvestmentAnalysisGroupInclude;

export type AnalysisAnswerRow = Prisma.InvestmentReviewAnswerGetPayload<object>;
export type AnalysisGroupRow = Prisma.InvestmentAnalysisGroupGetPayload<{
  include: typeof GROUP_INCLUDE;
}>;
export interface AssetRefRow {
  assetClass: InvestmentAssetClass;
  id: string;
  owner: OwnerType;
  ownerId: string;
}
export interface GroupDataRow {
  classes: { asset_class: InvestmentAssetClass; is_default: boolean }[];
  kind: AnalysisGroupKind;
  name: string;
  questions: { hint: null | string; text: string }[];
  weight: null | number;
}
export interface GroupPatchRow {
  archived?: boolean;
  classes?: { asset_class: InvestmentAssetClass; is_default: boolean }[];
  kind?: AnalysisGroupKind;
  name?: string;
  questions?: { hint: null | string; id?: string; text: string }[];
  weight?: null | number;
}
export type IAnalysisDatasource = {
  countMatrixReviews(assetId: string): Promise<number>;
  createGroups(
    owner: OwnerType,
    ownerId: string,
    groups: GroupDataRow[],
    applyDefaultsToExisting: boolean,
  ): Promise<AnalysisGroupRow[]>;
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<void>;
  findAnswers(reviewIds: string[]): Promise<AnalysisAnswerRow[]>;
  findAssetGroups(assetId: string): Promise<AnalysisGroupRow[]>;
  findGroupById(id: string): Promise<AnalysisGroupRow | null>;
  findGroups(
    owner: OwnerType,
    ownerId: string,
    includeArchived: boolean,
  ): Promise<AnalysisGroupRow[]>;
  findLatestAnswers(
    assetId: string,
    questionIds: string[],
  ): Promise<{ answer: AnalysisAnswer; question_id: string }[]>;
  findMatrixReviews(
    assetId: string,
    after: { id: string; reviewedOn: Date } | undefined,
    limit: number,
  ): Promise<MatrixReviewRowData[]>;
  replaceAssetGroups(assetId: string, groupIds: string[]): Promise<void>;
  setOrder(owner: OwnerType, ownerId: string, ids: string[]): Promise<void>;
  syncAssetDefaults(asset: AssetRefRow, dropOthers: boolean): Promise<void>;
  updateGroup(
    id: string,
    patch: GroupPatchRow,
    applyDefaultToExisting: boolean,
  ): Promise<{ group: AnalysisGroupRow; removedFromAssets: number }>;
};
export interface MatrixReviewRowData {
  id: string;
  matrix_answered: null | number;
  matrix_failed: boolean | null;
  matrix_score: null | number;
  matrix_total: null | number;
  note: null | string;
  reviewed_by_name: string;
  reviewed_on: Date;
}
