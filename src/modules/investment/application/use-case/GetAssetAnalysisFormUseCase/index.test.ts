import { answerFixture, groupFixture } from '@investment/domain/entity/mocks/analysis.fixture';
import { assetFixture } from '@investment/domain/entity/mocks/investment.fixture';
import { AnalysisAnswer } from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { investmentSpies, setup, spies } from './index.mocks';

const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const input = { accessibleOwners: owners, id: 'asset-1' };

beforeEach(() => {
  investmentSpies.findAssetById.mockResolvedValue(
    assetFixture({ id: 'asset-1', ownerId: 'user-1' }),
  );
});

describe('GetAssetAnalysisFormUseCase', () => {
  it('SHOULD return no group (no matrix in the modal) WHEN nothing is linked', async () => {
    spies.findAssetGroups.mockResolvedValue([]);

    expect(await setup.execute(input)).toEqual({ groups: [], previous: null });
    expect(spies.findLatestAnswers).not.toHaveBeenCalled();
  });

  it('SHOULD pre-fill each question with its latest answer AND describe the previous review', async () => {
    spies.findAssetGroups.mockResolvedValue([groupFixture()]);
    spies.findLatestAnswers.mockResolvedValue(new Map([['q-1', AnalysisAnswer.NO]]));
    spies.findMatrixReviews.mockResolvedValue([
      {
        answered: 1,
        byName: 'Ana',
        failed: false,
        note: null,
        reviewedOn: '2026-06-01',
        reviewId: 'r-1',
        score: 0,
        total: 2,
      },
    ]);
    spies.findAnswers.mockResolvedValue([
      answerFixture({ answer: AnalysisAnswer.NO, reviewId: 'r-1' }),
    ]);

    const result = await setup.execute(input);

    expect(result.groups[0]?.questions).toEqual([
      { hint: null, id: 'q-1', position: 0, previousAnswer: 'NO', text: 'Question 1' },
      { hint: 'hint', id: 'q-2', position: 1, previousAnswer: null, text: 'Question 2' },
    ]);
    expect(result.previous).toMatchObject({ reviewedOn: '2026-06-01', reviewId: 'r-1', score: 0 });
    expect(result.previous?.perGroup[0]).toMatchObject({ answered: 1, yes: 0 });
  });

  it('SHOULD have no previous WHEN the asset was never reviewed with the matrix', async () => {
    spies.findAssetGroups.mockResolvedValue([groupFixture()]);
    spies.findLatestAnswers.mockResolvedValue(new Map());
    spies.findMatrixReviews.mockResolvedValue([]);

    const result = await setup.execute(input);

    expect(result.previous).toBeNull();
    expect(spies.findAnswers).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 for an unreadable asset', async () => {
    investmentSpies.findAssetById.mockResolvedValue(undefined);

    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });
  });
});
