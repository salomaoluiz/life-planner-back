import { answerFixture, groupFixture } from '@investment/domain/entity/mocks/analysis.fixture';
import { assetFixture } from '@investment/domain/entity/mocks/investment.fixture';
import { AnalysisAnswer, AnalysisGroupKind, InvestmentAssetClass } from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { investmentSpies, setup, spies } from './index.mocks';

const input = { accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }], id: 'asset-1' };

function review(index: number, score: number, failed = false) {
  return {
    answered: 2,
    byName: 'Ana',
    failed,
    note: null,
    reviewedOn: `2026-0${index}-01`,
    reviewId: `r-${index}`,
    score,
    total: 2,
  };
}

beforeEach(() => {
  investmentSpies.findAssetById.mockResolvedValue(
    assetFixture({ id: 'asset-1', ownerId: 'user-1' }),
  );
  spies.findGroups.mockResolvedValue([
    groupFixture({ id: 'stock' }),
    groupFixture({
      classes: [{ assetClass: InvestmentAssetClass.BR_REIT, isDefault: true }],
      id: 'reit',
    }),
  ]);
  spies.findAssetGroups.mockResolvedValue([groupFixture({ id: 'stock' })]);
});

describe('GetAssetAnalysisUseCase', () => {
  it('SHOULD answer an empty block WHEN no review has a matrix', async () => {
    spies.findMatrixReviews.mockResolvedValue([]);

    const result = await setup.execute(input);

    expect(result).toMatchObject({ changes: [], evolution: [], latest: null, totalReviews: 0 });
    expect(result.groups).toEqual([
      { id: 'stock', kind: 'WEIGHTED', linked: true, name: 'Fundamental', weight: 1 },
    ]);
    expect(spies.findAnswers).not.toHaveBeenCalled();
  });

  it('SHOULD describe the latest result, the evolution (oldest first) AND what changed', async () => {
    spies.findMatrixReviews.mockResolvedValue([review(3, 0, true), review(2, 80)]);
    spies.findAnswers.mockResolvedValue([
      answerFixture({ answer: AnalysisAnswer.NO, reviewId: 'r-3' }),
      answerFixture({
        answer: AnalysisAnswer.YES,
        questionId: 'q-2',
        questionText: 'Q2',
        reviewId: 'r-3',
      }),
      answerFixture({
        answer: AnalysisAnswer.NO,
        groupId: 'gate',
        groupKind: AnalysisGroupKind.ELIMINATORY,
        groupName: 'Gate',
        groupWeight: null,
        questionId: 'q-9',
        questionText: 'Gate Q',
        reviewId: 'r-3',
      }),
      answerFixture({ answer: AnalysisAnswer.YES, reviewId: 'r-2' }),
      answerFixture({ answer: null, questionId: 'q-2', questionText: 'Q2', reviewId: 'r-2' }),
    ]);

    const result = await setup.execute(input);

    expect(result.evolution.map((point) => point.score)).toEqual([80, 0]);
    expect(result.latest).toMatchObject({
      failed: true,
      failingQuestions: [{ groupName: 'Gate', questionText: 'Gate Q' }],
      previousReviewedOn: '2026-02-01',
      reviewId: 'r-3',
      score: 0,
    });
    expect(result.changes).toEqual([
      { after: 'NO', before: 'YES', groupName: 'Fundamental', questionText: 'Question 1' },
      { after: 'YES', before: 'BLANK', groupName: 'Fundamental', questionText: 'Q2' },
    ]);
    expect(result.totalReviews).toBe(2);
    expect(spies.countMatrixReviews).not.toHaveBeenCalled();
  });

  it('SHOULD have no changes with one review AND count the reviews WHEN the 12 are full', async () => {
    spies.findMatrixReviews.mockResolvedValueOnce([review(1, 50)]);
    spies.findAnswers.mockResolvedValue([answerFixture({ reviewId: 'r-1' })]);
    expect((await setup.execute(input)).changes).toEqual([]);

    spies.findMatrixReviews.mockResolvedValueOnce(
      Array.from({ length: 12 }, (_, index) => review((index % 9) + 1, 50)),
    );
    spies.countMatrixReviews.mockResolvedValue(30);
    expect((await setup.execute(input)).totalReviews).toBe(30);
  });

  it('SHOULD answer 404 for an unreadable asset', async () => {
    investmentSpies.findAssetById.mockResolvedValue(undefined);

    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });
  });
});
