import { AnalysisGroupEntity, ReviewAnswerEntity } from '@investment/domain/entity/AnalysisEntity';
import { AnalysisAnswer, AnalysisGroupKind, InvestmentAssetClass } from '@investment/domain/enum';
import { IAnalysisRepository } from '@investment/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export function analysisRepositorySpies(): Record<keyof IAnalysisRepository, jest.Mock> {
  return {
    countMatrixReviews: jest.fn(),
    createGroups: jest.fn(),
    deleteByOwner: jest.fn(),
    findAnswers: jest.fn(),
    findAssetGroups: jest.fn(),
    findGroupById: jest.fn(),
    findGroups: jest.fn(),
    findLatestAnswers: jest.fn(),
    findMatrixReviews: jest.fn(),
    replaceAssetGroups: jest.fn(),
    setOrder: jest.fn(),
    syncAssetDefaults: jest.fn(),
    updateGroup: jest.fn(),
  };
}
export function answerFixture(overrides: Partial<ReviewAnswerEntity> = {}): ReviewAnswerEntity {
  return {
    answer: AnalysisAnswer.YES,
    groupId: 'group-1',
    groupKind: AnalysisGroupKind.WEIGHTED,
    groupName: 'Fundamental',
    groupPosition: 0,
    groupWeight: 1,
    questionHint: null,
    questionId: 'q-1',
    questionPosition: 0,
    questionText: 'Question 1',
    reviewId: 'review-1',
    ...overrides,
  };
}
export function groupFixture(overrides: Partial<AnalysisGroupEntity> = {}): AnalysisGroupEntity {
  return {
    archivedAt: null,
    assetCount: 0,
    classes: [{ assetClass: InvestmentAssetClass.BR_STOCK, isDefault: true }],
    id: 'group-1',
    kind: AnalysisGroupKind.WEIGHTED,
    name: 'Fundamental',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    position: 0,
    questions: [
      { hint: null, id: 'q-1', position: 0, text: 'Question 1' },
      { hint: 'hint', id: 'q-2', position: 1, text: 'Question 2' },
    ],
    weight: 1,
    ...overrides,
  };
}
