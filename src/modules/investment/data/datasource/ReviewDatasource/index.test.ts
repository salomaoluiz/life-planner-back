import { setup, spies, wireTransaction } from './index.mocks';

const owners = [{ owner: 'USER', ownerId: 'u' }] as never;
const asset = {
  asset_class: 'BR_STOCK',
  entered_agenda_on: null,
  id: 'a1',
  name: 'Itausa',
  next_review_on: new Date('2026-12-10T00:00:00Z'),
  owner: 'USER',
  owner_id: 'u',
  postponed_at: null,
  postponed_from_on: null,
  ticker: 'ITSA4',
};

beforeEach(() => {
  jest.resetAllMocks();
  wireTransaction();
});

describe('ReviewDatasource', () => {
  it('SHOULD read the agenda with the last review date in two queries', async () => {
    spies.assetFindMany.mockResolvedValue([asset]);
    spies.reviewGroupBy.mockResolvedValue([
      { _max: { reviewed_on: new Date('2026-06-01T00:00:00Z') }, asset_id: 'a1' },
    ]);

    const rows = await (await setup()).findAgenda(owners);

    expect(rows).toEqual([
      expect.objectContaining({
        assetId: 'a1',
        lastReviewedOn: new Date('2026-06-01T00:00:00Z'),
        ticker: 'ITSA4',
      }),
    ]);
    expect(spies.assetFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ status: 'ACTIVE' }) }),
    );
  });

  it('SHOULD read nothing for no owners AND skip the review query for no assets', async () => {
    const datasource = await setup();

    expect(await datasource.findAgenda([])).toEqual([]);
    expect(await datasource.findDue([], new Date())).toEqual([]);
    expect(await datasource.findSettingsByOwners([])).toEqual([]);

    spies.assetFindMany.mockResolvedValue([]);
    expect(await datasource.findAgenda(owners)).toEqual([]);
    expect(spies.reviewGroupBy).not.toHaveBeenCalled();
  });

  it('SHOULD list the assets due on or before a day', async () => {
    spies.assetFindMany.mockResolvedValue([asset, { ...asset, id: 'a2', next_review_on: null }]);

    const rows = await (await setup()).findDue(owners, new Date('2026-12-10T00:00:00Z'));

    expect(rows.map((row) => row.assetId)).toEqual(['a1']);
    expect(spies.assetFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          next_review_on: { lte: new Date('2026-12-10T00:00:00Z') },
        }),
      }),
    );
  });

  it('SHOULD page the reviews by (reviewed_on, id) AND read the last one', async () => {
    spies.reviewFindMany.mockResolvedValue([]);
    spies.reviewFindFirst.mockResolvedValue(null);
    const datasource = await setup();
    const date = new Date('2026-06-01T00:00:00Z');

    await datasource.findReviews('a1', { id: 'r1', reviewedOn: date }, 21);
    await datasource.findReviews('a1', undefined, 21);
    await datasource.findLastReview('a1');

    expect(spies.reviewFindMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        take: 21,
        where: {
          asset_id: 'a1',
          OR: [{ reviewed_on: { lt: date } }, { id: { lt: 'r1' }, reviewed_on: date }],
        },
      }),
    );
    expect(spies.reviewFindMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ where: { asset_id: 'a1' } }),
    );
  });

  it('SHOULD read the settings of one owner and of several', async () => {
    spies.settingsFindUnique.mockResolvedValue(null);
    spies.settingsFindMany.mockResolvedValue([]);
    const datasource = await setup();

    await datasource.findSettings('USER' as never, 'u');
    await datasource.findSettingsByOwners(owners);

    expect(spies.settingsFindUnique).toHaveBeenCalledWith({
      where: { owner_owner_id: { owner: 'USER', owner_id: 'u' } },
    });
    expect(spies.settingsFindMany).toHaveBeenCalledTimes(1);
  });

  it('SHOULD delete the settings of an owner', async () => {
    await (await setup()).deleteByOwner('USER' as never, 'u');

    expect(spies.settingsDeleteMany).toHaveBeenCalledWith({
      where: { owner: 'USER', owner_id: 'u' },
    });
  });

  it('SHOULD lock the settings row FOR UPDATE before the work AND run the unit on the same transaction', async () => {
    spies.assetFindMany.mockResolvedValue([]);
    spies.settingsFindUnique.mockResolvedValue({ enabled: true });
    spies.settingsUpsert.mockResolvedValue({ enabled: true, window_months: 3 });
    spies.reviewCreate.mockResolvedValue({ id: 'r1' });
    const order: string[] = [];

    spies.settingsUpsert.mockImplementation(async () => {
      order.push('upsert');

      return { enabled: true, window_months: 3 };
    });
    spies.queryRaw.mockImplementation(async () => {
      order.push('lock');
    });

    const date = new Date('2026-12-10T00:00:00Z');
    const result = await (
      await setup()
    ).withLock('USER' as never, 'u', async (unit) => {
      order.push('work');
      await unit.setDates([
        {
          assetId: 'a1',
          enteredAgendaOn: date,
          nextReviewOn: date,
          postponedAt: null,
          postponedFromOn: null,
        },
      ]);
      await unit.setScore('a1', 80);
      await unit.clearInactive();
      await unit.insertReview({ asset_id: 'a1' } as never);
      await unit.saveSettings(true, 3);
      await unit.settings();

      return unit.agenda();
    });

    expect(result).toEqual([]);
    expect(order.slice(0, 3)).toEqual(['upsert', 'lock', 'work']);
    expect(spies.assetUpdate).toHaveBeenCalledWith({
      data: {
        entered_agenda_on: date,
        next_review_on: date,
        postponed_at: null,
        postponed_from_on: null,
      },
      where: { id: 'a1' },
    });
    expect(spies.assetUpdate).toHaveBeenCalledWith({ data: { score: 80 }, where: { id: 'a1' } });
    expect(spies.assetUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ status: { not: 'ACTIVE' } }) }),
    );
  });

  it('SHOULD write the answers with the review (spec 142) AND skip them when there are none', async () => {
    spies.settingsUpsert.mockResolvedValue({});
    spies.reviewCreate.mockResolvedValue({ id: 'r1' });

    const datasource = await setup();
    const answer = { answer: 'YES', question_text: 'Q' } as never;

    await datasource.withLock('USER' as never, 'u', async (unit) => {
      await unit.insertReview({ answers: [answer], asset_id: 'a1', matrix_total: 1 } as never);
      await unit.insertReview({ answers: [], asset_id: 'a1' } as never);
      await unit.insertReview({ asset_id: 'a1' } as never);
    });

    expect(spies.reviewCreate).toHaveBeenNthCalledWith(1, {
      data: {
        answers: { createMany: { data: [answer] } },
        asset_id: 'a1',
        matrix_total: 1,
      },
    });
    expect(spies.reviewCreate).toHaveBeenNthCalledWith(2, { data: { asset_id: 'a1' } });
    expect(spies.reviewCreate).toHaveBeenNthCalledWith(3, { data: { asset_id: 'a1' } });
  });
});
