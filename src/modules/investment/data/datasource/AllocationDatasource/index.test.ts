import { setup, spies } from './index.mocks';

beforeEach(() => {
  jest.resetAllMocks();
  spies.targetDeleteMany.mockReturnValue('delete-targets');
  spies.targetCreateMany.mockReturnValue('create-targets');
  spies.settingsDeleteMany.mockReturnValue('delete-settings');
});

describe('AllocationDatasource', () => {
  it('SHOULD replace the targets in ONE transaction (delete then insert)', async () => {
    await (
      await setup()
    ).replaceTargets('USER', 'u', [
      { asset_class: 'BR_STOCK', max_asset_in_class_bp: 2000, target_bp: 10_000 },
    ]);

    expect(spies.transaction).toHaveBeenCalledTimes(1);
    expect(spies.transaction).toHaveBeenCalledWith(['delete-targets', 'create-targets']);
    expect(spies.targetDeleteMany).toHaveBeenCalledWith({
      where: { owner: 'USER', owner_id: 'u' },
    });
    expect(spies.targetCreateMany).toHaveBeenCalledWith({
      data: [
        {
          asset_class: 'BR_STOCK',
          max_asset_in_class_bp: 2000,
          owner: 'USER',
          owner_id: 'u',
          target_bp: 10_000,
        },
      ],
    });
  });

  it('SHOULD read targets AND settings of the owner', async () => {
    spies.targetFindMany.mockResolvedValue([]);
    spies.settingsFindUnique.mockResolvedValue(null);
    const datasource = await setup();

    expect(await datasource.findTargets('USER', 'u')).toEqual([]);
    expect(await datasource.findSettings('USER', 'u')).toBeNull();
    expect(spies.settingsFindUnique).toHaveBeenCalledWith({
      where: { owner_owner_id: { owner: 'USER', owner_id: 'u' } },
    });
  });

  it('SHOULD upsert the settings', async () => {
    spies.settingsUpsert.mockResolvedValue({ max_assets: 2 });

    await (await setup()).upsertSettings('FAMILY', 'f', { max_assets: 2, min_block_cents: 5 });

    expect(spies.settingsUpsert).toHaveBeenCalledWith({
      create: { max_assets: 2, min_block_cents: 5, owner: 'FAMILY', owner_id: 'f' },
      update: { max_assets: 2, min_block_cents: 5 },
      where: { owner_owner_id: { owner: 'FAMILY', owner_id: 'f' } },
    });
  });

  it('SHOULD delete targets AND settings of an owner together', async () => {
    await (await setup()).deleteByOwner('FAMILY', 'f');

    expect(spies.transaction).toHaveBeenCalledWith(['delete-targets', 'delete-settings']);
  });
});
