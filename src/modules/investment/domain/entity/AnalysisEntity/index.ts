import { AnalysisAnswer, AnalysisGroupKind, InvestmentAssetClass } from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 142: the Fundamental matrix. A group belongs to one owner and lists the classes where it can be chosen.
export interface AnalysisClassLink {
  assetClass: InvestmentAssetClass;
  isDefault: boolean;
}
export interface AnalysisGroupEntity {
  archivedAt: Date | null;
  assetCount: number;
  classes: AnalysisClassLink[];
  id: string;
  kind: AnalysisGroupKind;
  name: string;
  owner: OwnerType;
  ownerId: string;
  position: number;
  questions: AnalysisQuestionEntity[];
  weight: null | number;
}
export interface AnalysisQuestionEntity {
  hint: null | string;
  id: string;
  position: number;
  text: string;
}
export interface AnalysisQuestionInput {
  hint?: null | string;
  id?: string;
  text: string;
}
// What a review stores for one active question of a linked group (FR 16). `answer` null = blank.
export interface MatrixFailingQuestion {
  groupName: string;
  questionText: string;
}
export interface MatrixGroupResult {
  answered: number;
  blank: number;
  groupId: null | string;
  kind: AnalysisGroupKind;
  name: string;
  no: number;
  unknown: number;
  weight: null | number;
  yes: number;
}
export interface MatrixResult {
  answered: number;
  failed: boolean;
  failingQuestions: MatrixFailingQuestion[];
  perGroup: MatrixGroupResult[];
  // 0 when failed, null when there is no weighted group (spec 170: nothing answered is 50).
  score: null | number;
  total: number;
  // The weighted percentage that is hidden by a failure ("would be N").
  wouldBeScore: null | number;
}
export type NewReviewAnswer = Omit<ReviewAnswerEntity, 'reviewId'>;
export interface ReviewAnswerEntity {
  answer: AnalysisAnswer | null;
  groupId: null | string;
  groupKind: AnalysisGroupKind;
  groupName: string;
  groupPosition: number;
  groupWeight: null | number;
  questionHint: null | string;
  questionId: null | string;
  questionPosition: number;
  questionText: string;
  reviewId: string;
}
// Stored on the review (FR 16): all null when the asset had no linked group.
export interface ReviewMatrix {
  answered: number;
  failed: boolean;
  score: null | number;
  total: number;
}
