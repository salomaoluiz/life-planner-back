import { answerFixture } from '@investment/domain/entity/mocks/analysis.fixture';
import { assetFixture } from '@investment/domain/entity/mocks/investment.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { investmentSpies, setup, spies } from './index.mocks';

const input = { accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }], id: 'asset-1' };

function review(index: number) {
  return {
    answered: 2,
    byName: 'Ana',
    failed: false,
    note: null,
    reviewedOn: `2026-0${index}-01`,
    reviewId: `r-${index}`,
    score: 50,
    total: 2,
  };
}

beforeEach(() => {
  investmentSpies.findAssetById.mockResolvedValue(
    assetFixture({ id: 'asset-1', ownerId: 'user-1' }),
  );
  spies.countMatrixReviews.mockResolvedValue(7);
  spies.findAnswers.mockResolvedValue([answerFixture({ reviewId: 'r-6' })]);
});

describe('GetAssetAnalysisHistoryUseCase', () => {
  it('SHOULD show five reviews AND use the sixth only as baseline and next-page marker', async () => {
    spies.findMatrixReviews.mockResolvedValue([6, 5, 4, 3, 2, 1].map(review));

    const result = await setup.execute({ ...input, changedOnly: true, groupId: 'group-1' });

    expect(spies.findMatrixReviews).toHaveBeenCalledWith('asset-1', undefined, 6);
    expect(result.columns.map((column) => column.reviewId)).toEqual([
      'r-6',
      'r-5',
      'r-4',
      'r-3',
      'r-2',
    ]);
    expect(result.nextCursor).toBe(Buffer.from('2026-02-01|r-2').toString('base64url'));
    expect(result.totalReviews).toBe(7);
    expect(spies.findAnswers).toHaveBeenCalledWith(['r-6', 'r-5', 'r-4', 'r-3', 'r-2', 'r-1']);
  });

  it('SHOULD end the pages WHEN there are at most five reviews AND read the cursor', async () => {
    spies.findMatrixReviews.mockResolvedValue([2, 1].map(review));

    const result = await setup.execute({
      ...input,
      cursor: Buffer.from('2026-03-01|r-3').toString('base64url'),
    });

    expect(spies.findMatrixReviews).toHaveBeenCalledWith(
      'asset-1',
      { id: 'r-3', reviewedOn: '2026-03-01' },
      6,
    );
    expect(result.nextCursor).toBeNull();
    expect(result.columns).toHaveLength(2);
  });

  it('SHOULD ignore a malformed cursor AND answer 404 for an unreadable asset', async () => {
    spies.findMatrixReviews.mockResolvedValue([]);
    await setup.execute({ ...input, cursor: 'garbage' });
    expect(spies.findMatrixReviews).toHaveBeenCalledWith('asset-1', undefined, 6);

    investmentSpies.findAssetById.mockResolvedValue(undefined);
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });
  });
});
