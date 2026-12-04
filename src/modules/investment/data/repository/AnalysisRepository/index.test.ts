import { AnalysisAnswer, AnalysisGroupKind, InvestmentAssetClass } from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const access = { owner: OwnerType.USER, ownerId: 'u' };
const row = {
  _count: { asset_links: 4 },
  archived_at: null,
  classes: [
    { asset_class: 'BR_STOCK', group_id: 'g1', is_default: false },
    { asset_class: 'BR_REIT', group_id: 'g1', is_default: true },
  ],
  id: 'g1',
  kind: 'WEIGHTED',
  name: 'Brick',
  owner: 'USER',
  owner_id: 'u',
  position: 2,
  questions: [{ hint: null, id: 'q1', position: 0, text: 'Q1' }],
  weight: 2,
};

describe('AnalysisRepository', () => {
  it('SHOULD map a group with sorted classes, its questions AND the asset count', async () => {
    spies.findGroups.mockResolvedValue([row]);

    const [group] = await setup.findGroups(access, false);

    expect(group).toEqual({
      archivedAt: null,
      assetCount: 4,
      classes: [
        { assetClass: 'BR_REIT', isDefault: true },
        { assetClass: 'BR_STOCK', isDefault: false },
      ],
      id: 'g1',
      kind: AnalysisGroupKind.WEIGHTED,
      name: 'Brick',
      owner: OwnerType.USER,
      ownerId: 'u',
      position: 2,
      questions: [{ hint: null, id: 'q1', position: 0, text: 'Q1' }],
      weight: 2,
    });
    expect(spies.findGroups).toHaveBeenCalledWith('USER', 'u', false);
  });

  it('SHOULD find a group by id, none when missing, AND the groups of an asset', async () => {
    spies.findGroupById.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    spies.findAssetGroups.mockResolvedValue([row]);

    expect((await setup.findGroupById('g1'))?.id).toBe('g1');
    expect(await setup.findGroupById('x')).toBeUndefined();
    expect(await setup.findAssetGroups('a1')).toHaveLength(1);
  });

  it('SHOULD create groups with snake_case classes', async () => {
    spies.createGroups.mockResolvedValue([row]);

    await setup.createGroups(
      access,
      [
        {
          classes: [{ assetClass: InvestmentAssetClass.BR_REIT, isDefault: true }],
          kind: AnalysisGroupKind.WEIGHTED,
          name: 'Brick',
          questions: [],
          weight: 1,
        },
      ],
      true,
    );

    expect(spies.createGroups).toHaveBeenCalledWith(
      'USER',
      'u',
      [expect.objectContaining({ classes: [{ asset_class: 'BR_REIT', is_default: true }] })],
      true,
    );
  });

  it('SHOULD update with a patch AND return the removed count', async () => {
    spies.updateGroup.mockResolvedValue({ group: row, removedFromAssets: 2 });

    const result = await setup.updateGroup(
      'g1',
      {
        archived: false,
        classes: [{ assetClass: InvestmentAssetClass.BR_STOCK, isDefault: false }],
        name: 'N',
        questions: [{ text: 'Q' }, { hint: 'h', id: 'q1', text: 'K' }],
      },
      true,
    );

    expect(result.removedFromAssets).toBe(2);
    expect(spies.updateGroup).toHaveBeenCalledWith(
      'g1',
      {
        archived: false,
        classes: [{ asset_class: 'BR_STOCK', is_default: false }],
        kind: undefined,
        name: 'N',
        questions: [
          { hint: null, id: undefined, text: 'Q' },
          { hint: 'h', id: 'q1', text: 'K' },
        ],
        weight: undefined,
      },
      true,
    );
  });

  it('SHOULD map answers with their snapshot AND the latest answers by question', async () => {
    spies.findAnswers.mockResolvedValue([
      {
        answer: 'NO',
        group_id: null,
        group_kind: 'ELIMINATORY',
        group_name: 'Gate',
        group_position: 1,
        group_weight: null,
        question_hint: 'h',
        question_id: null,
        question_position: 3,
        question_text: 'Q',
        review_id: 'r1',
      },
      { answer: null, group_kind: 'WEIGHTED', review_id: 'r1' },
    ]);
    spies.findLatestAnswers.mockResolvedValue([{ answer: 'YES', question_id: 'q1' }]);

    const [first, second] = await setup.findAnswers(['r1']);

    expect(first).toEqual({
      answer: AnalysisAnswer.NO,
      groupId: null,
      groupKind: AnalysisGroupKind.ELIMINATORY,
      groupName: 'Gate',
      groupPosition: 1,
      groupWeight: null,
      questionHint: 'h',
      questionId: null,
      questionPosition: 3,
      questionText: 'Q',
      reviewId: 'r1',
    });
    expect(second?.answer).toBeNull();
    expect(await setup.findLatestAnswers('a1', ['q1'])).toEqual(
      new Map([['q1', AnalysisAnswer.YES]]),
    );
  });

  it('SHOULD map the matrix reviews with the keyset cursor AND count them', async () => {
    spies.findMatrixReviews.mockResolvedValue([
      {
        id: 'r1',
        matrix_answered: null,
        matrix_failed: null,
        matrix_score: 70,
        matrix_total: null,
        note: 'n',
        reviewed_by_name: 'Ana',
        reviewed_on: new Date('2026-06-01T00:00:00Z'),
      },
    ]);
    spies.countMatrixReviews.mockResolvedValue(9);

    const [review] = await setup.findMatrixReviews('a1', { id: 'r9', reviewedOn: '2026-07-01' }, 6);

    expect(review).toEqual({
      answered: 0,
      byName: 'Ana',
      failed: false,
      note: 'n',
      reviewedOn: '2026-06-01',
      reviewId: 'r1',
      score: 70,
      total: 0,
    });
    expect(spies.findMatrixReviews).toHaveBeenCalledWith(
      'a1',
      { id: 'r9', reviewedOn: new Date('2026-07-01T00:00:00Z') },
      6,
    );
    await setup.findMatrixReviews('a1', undefined, 6);
    expect(spies.findMatrixReviews).toHaveBeenLastCalledWith('a1', undefined, 6);
    expect(await setup.countMatrixReviews('a1')).toBe(9);
  });

  it('SHOULD forward links, order, sync AND the owner purge', async () => {
    const asset = {
      assetClass: InvestmentAssetClass.BR_STOCK,
      id: 'a1',
      owner: OwnerType.USER,
      ownerId: 'u',
    };

    await setup.replaceAssetGroups('a1', ['g1']);
    await setup.setOrder(access, ['g1']);
    await setup.syncAssetDefaults(asset, true);
    await setup.deleteByOwner(access);

    expect(spies.replaceAssetGroups).toHaveBeenCalledWith('a1', ['g1']);
    expect(spies.setOrder).toHaveBeenCalledWith('USER', 'u', ['g1']);
    expect(spies.syncAssetDefaults).toHaveBeenCalledWith(asset, true);
    expect(spies.deleteByOwner).toHaveBeenCalledWith('USER', 'u');
  });
});
