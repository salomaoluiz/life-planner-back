import { setup, spies, wireTransaction } from './index.mocks';

const classes = [
  { asset_class: 'BR_STOCK', is_default: true },
  { asset_class: 'BR_REIT', is_default: false },
] as never;
const draft = {
  classes,
  kind: 'WEIGHTED',
  name: 'Brick',
  questions: [{ hint: null, text: 'Q1' }],
  weight: 2,
} as never;

beforeEach(() => {
  jest.resetAllMocks();
  wireTransaction();
});

describe('AnalysisDatasource', () => {
  describe('createGroups', () => {
    it('SHOULD append the groups after the last position AND link the defaults to existing assets', async () => {
      spies.groupAggregate.mockResolvedValue({ _max: { position: 4 } });
      spies.groupCreate.mockResolvedValue({ id: 'g1' });
      spies.assetFindMany.mockResolvedValue([{ id: 'a1' }, { id: 'a2' }]);
      spies.groupFindMany.mockResolvedValue([{ id: 'g1' }]);

      const rows = await (await setup()).createGroups('USER' as never, 'u', [draft], true);

      expect(rows).toEqual([{ id: 'g1' }]);
      expect(spies.groupCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({ name: 'Brick', owner_id: 'u', position: 5, weight: 2 }),
      });
      expect(spies.assetFindMany).toHaveBeenCalledWith({
        select: { id: true },
        where: expect.objectContaining({ asset_class: { in: ['BR_STOCK'] }, status: 'ACTIVE' }),
      });
      expect(spies.assetLinkCreateMany).toHaveBeenCalledWith({
        data: [
          { asset_id: 'a1', group_id: 'g1' },
          { asset_id: 'a2', group_id: 'g1' },
        ],
        skipDuplicates: true,
      });
    });

    it('SHOULD start at 0, skip the linking AND skip it when no class is default', async () => {
      spies.groupAggregate.mockResolvedValue({ _max: { position: null } });
      spies.groupCreate.mockResolvedValue({ id: 'g1' });
      spies.groupFindMany.mockResolvedValue([]);

      const datasource = await setup();

      await datasource.createGroups('USER' as never, 'u', [draft], false);
      expect(spies.groupCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({ position: 0 }),
      });
      expect(spies.assetFindMany).not.toHaveBeenCalled();

      await datasource.createGroups(
        'USER' as never,
        'u',
        [
          {
            ...(draft as object),
            classes: [{ asset_class: 'BR_REIT', is_default: false }],
          } as never,
        ],
        true,
      );
      expect(spies.assetFindMany).not.toHaveBeenCalled();
    });

    it('SHOULD answer 409 MATRIX_GROUP_NAME_IN_USE on a unique violation AND rethrow other errors', async () => {
      spies.groupAggregate.mockResolvedValue({ _max: { position: 0 } });
      spies.groupCreate.mockRejectedValueOnce({ code: 'P2002' });

      await expect(
        (await setup()).createGroups('USER' as never, 'u', [draft], false),
      ).rejects.toMatchObject({ response: { code: 'MATRIX_GROUP_NAME_IN_USE' }, status: 409 });

      spies.groupCreate.mockRejectedValueOnce(new Error('boom'));
      await expect(
        (await setup()).createGroups('USER' as never, 'u', [draft], false),
      ).rejects.toThrow('boom');
    });
  });

  describe('reads', () => {
    it('SHOULD read groups, one group, the groups of an asset, answers AND counts', async () => {
      const datasource = await setup();

      spies.groupFindMany.mockResolvedValue([]);
      spies.groupFindUnique.mockResolvedValue(null);
      spies.answerFindMany.mockResolvedValue([]);
      spies.reviewCount.mockResolvedValue(3);

      await datasource.findGroups('USER' as never, 'u', false);
      expect(spies.groupFindMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: { archived_at: null, owner: 'USER', owner_id: 'u' } }),
      );
      await datasource.findGroups('USER' as never, 'u', true);
      expect(spies.groupFindMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: { owner: 'USER', owner_id: 'u' } }),
      );
      await datasource.findAssetGroups('a1');
      expect(spies.groupFindMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: { archived_at: null, asset_links: { some: { asset_id: 'a1' } } },
        }),
      );
      expect(await datasource.findGroupById('g1')).toBeNull();
      expect(await datasource.findAnswers([])).toEqual([]);
      expect(spies.answerFindMany).not.toHaveBeenCalled();
      await datasource.findAnswers(['r1']);
      expect(spies.answerFindMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { review_id: { in: ['r1'] } } }),
      );
      expect(await datasource.countMatrixReviews('a1')).toBe(3);
    });

    it('SHOULD read the latest answers with one query AND none without questions', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([{ answer: 'YES', question_id: 'q1' }]);

      expect(await datasource.findLatestAnswers('a1', [])).toEqual([]);
      expect(spies.queryRaw).not.toHaveBeenCalled();
      expect(await datasource.findLatestAnswers('a1', ['q1'])).toEqual([
        { answer: 'YES', question_id: 'q1' },
      ]);
    });

    it('SHOULD page the matrix reviews newest first with a keyset cursor', async () => {
      const datasource = await setup();

      spies.reviewFindMany.mockResolvedValue([]);

      await datasource.findMatrixReviews('a1', undefined, 6);
      expect(spies.reviewFindMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          take: 6,
          where: { asset_id: 'a1', matrix_total: { gt: 0 } },
        }),
      );

      const day = new Date('2026-06-01T00:00:00Z');

      await datasource.findMatrixReviews('a1', { id: 'r9', reviewedOn: day }, 6);
      expect(spies.reviewFindMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [{ reviewed_on: { lt: day } }, { id: { lt: 'r9' }, reviewed_on: day }],
          }),
        }),
      );
    });
  });

  describe('asset links', () => {
    it('SHOULD replace the links of an asset in one transaction', async () => {
      await (await setup()).replaceAssetGroups('a1', ['g1', 'g2']);

      expect(spies.assetLinkDeleteMany).toHaveBeenCalledWith({
        where: { asset_id: 'a1', group_id: { notIn: ['g1', 'g2'] } },
      });
      expect(spies.assetLinkCreateMany).toHaveBeenCalledWith({
        data: [
          { asset_id: 'a1', group_id: 'g1' },
          { asset_id: 'a1', group_id: 'g2' },
        ],
        skipDuplicates: true,
      });
    });

    it('SHOULD add the class defaults AND first drop the links that no longer fit on a change', async () => {
      const datasource = await setup();
      const asset = { assetClass: 'BR_REIT', id: 'a1', owner: 'USER', ownerId: 'u' } as never;

      spies.groupFindMany.mockResolvedValue([{ id: 'g9' }]);

      await datasource.syncAssetDefaults(asset, false);
      expect(spies.assetLinkDeleteMany).not.toHaveBeenCalled();
      expect(spies.assetLinkCreateMany).toHaveBeenCalledWith({
        data: [{ asset_id: 'a1', group_id: 'g9' }],
        skipDuplicates: true,
      });

      await datasource.syncAssetDefaults(asset, true);
      expect(spies.assetLinkDeleteMany).toHaveBeenCalledWith({
        where: {
          asset_id: 'a1',
          group: {
            OR: [
              { classes: { none: { asset_class: 'BR_REIT' } } },
              { NOT: { owner: 'USER', owner_id: 'u' } },
            ],
          },
        },
      });
    });
  });

  describe('updateGroup', () => {
    const current = {
      classes: [
        { asset_class: 'BR_STOCK', is_default: true },
        { asset_class: 'BR_REIT', is_default: true },
      ],
      owner: 'USER',
      owner_id: 'u',
    };

    it('SHOULD patch the columns, drop the removed classes from assets AND rewrite the classes', async () => {
      spies.groupFindUniqueOrThrow.mockResolvedValueOnce(current).mockResolvedValue({ id: 'g1' });
      spies.assetLinkDeleteMany.mockResolvedValue({ count: 3 });

      const result = await (
        await setup()
      ).updateGroup(
        'g1',
        {
          archived: true,
          classes: [{ asset_class: 'BR_STOCK', is_default: false }],
          kind: 'ELIMINATORY',
          name: 'New',
          weight: null,
        } as never,
        false,
      );

      expect(result).toEqual({ group: { id: 'g1' }, removedFromAssets: 3 });
      expect(spies.groupUpdate).toHaveBeenCalledWith({
        data: {
          archived_at: expect.any(Date),
          kind: 'ELIMINATORY',
          name: 'New',
          weight: null,
        },
        where: { id: 'g1' },
      });
      expect(spies.assetLinkDeleteMany).toHaveBeenCalledWith({
        where: { asset: { asset_class: { in: ['BR_REIT'] } }, group_id: 'g1' },
      });
      expect(spies.classCreateMany).toHaveBeenCalledWith({
        data: [{ asset_class: 'BR_STOCK', group_id: 'g1', is_default: false }],
      });
    });

    it('SHOULD unarchive, keep the classes AND link the defaults of the current ones when asked', async () => {
      spies.groupFindUniqueOrThrow.mockResolvedValueOnce(current).mockResolvedValue({ id: 'g1' });
      spies.assetFindMany.mockResolvedValue([{ id: 'a1' }]);

      const result = await (await setup()).updateGroup('g1', { archived: false }, true);

      expect(result.removedFromAssets).toBe(0);
      expect(spies.groupUpdate).toHaveBeenCalledWith({
        data: { archived_at: null },
        where: { id: 'g1' },
      });
      expect(spies.classDeleteMany).not.toHaveBeenCalled();
      expect(spies.assetFindMany).toHaveBeenCalledWith({
        select: { id: true },
        where: expect.objectContaining({ asset_class: { in: ['BR_STOCK', 'BR_REIT'] } }),
      });
    });

    it('SHOULD not count removals WHEN classes only grow', async () => {
      spies.groupFindUniqueOrThrow.mockResolvedValueOnce(current).mockResolvedValue({ id: 'g1' });

      const result = await (
        await setup()
      ).updateGroup(
        'g1',
        {
          classes: [...(current.classes as never[]), { asset_class: 'PRIVATE', is_default: false }],
        },
        false,
      );

      expect(result.removedFromAssets).toBe(0);
      expect(spies.assetLinkDeleteMany).not.toHaveBeenCalled();
    });

    it('SHOULD write the question list: keep, create AND archive the missing', async () => {
      spies.groupFindUniqueOrThrow.mockResolvedValueOnce(current).mockResolvedValue({ id: 'g1' });
      spies.questionFindMany.mockResolvedValue([{ id: 'q1' }, { id: 'q2' }]);

      await (
        await setup()
      ).updateGroup(
        'g1',
        {
          questions: [
            { hint: 'h', id: 'q1', text: 'Kept' },
            { hint: null, text: 'New' },
          ],
        },
        false,
      );

      expect(spies.questionUpdateMany).toHaveBeenCalledWith({
        data: { archived_at: expect.any(Date) },
        where: { id: { in: ['q2'] } },
      });
      expect(spies.questionUpdate).toHaveBeenCalledWith({
        data: { hint: 'h', position: 0, text: 'Kept' },
        where: { id: 'q1' },
      });
      expect(spies.questionCreate).toHaveBeenCalledWith({
        data: { group_id: 'g1', hint: null, position: 1, text: 'New' },
      });
    });

    it('SHOULD not archive anything WHEN every active question is kept AND answer 409 on a name clash', async () => {
      spies.groupFindUniqueOrThrow.mockResolvedValueOnce(current).mockResolvedValue({ id: 'g1' });
      spies.questionFindMany.mockResolvedValue([{ id: 'q1' }]);

      await (
        await setup()
      ).updateGroup('g1', { questions: [{ hint: null, id: 'q1', text: 'Same' }] }, false);
      expect(spies.questionUpdateMany).not.toHaveBeenCalled();

      spies.groupFindUniqueOrThrow.mockResolvedValueOnce(current);
      spies.groupUpdate.mockRejectedValueOnce({ code: 'P2002' });
      await expect((await setup()).updateGroup('g1', { name: 'x' }, false)).rejects.toMatchObject({
        status: 409,
      });
    });
  });

  describe('order and delete', () => {
    it('SHOULD number the groups in the given order inside the owner', async () => {
      await (await setup()).setOrder('USER' as never, 'u', ['b', 'a']);

      expect(spies.groupUpdateMany).toHaveBeenNthCalledWith(1, {
        data: { position: 0 },
        where: { id: 'b', owner: 'USER', owner_id: 'u' },
      });
      expect(spies.groupUpdateMany).toHaveBeenNthCalledWith(2, {
        data: { position: 1 },
        where: { id: 'a', owner: 'USER', owner_id: 'u' },
      });
    });

    it('SHOULD delete the groups of an owner', async () => {
      await (await setup()).deleteByOwner('USER' as never, 'u');

      expect(spies.groupDeleteMany).toHaveBeenCalledWith({
        where: { owner: 'USER', owner_id: 'u' },
      });
    });
  });
});
