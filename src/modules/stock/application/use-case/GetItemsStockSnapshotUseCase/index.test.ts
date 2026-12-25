import { accessibleOwners, build, stockRepositoryMock } from '@stock/application/mocks/stock.mocks';

import { GetItemsStockSnapshotUseCase } from './index';

const stock = stockRepositoryMock();
let setup: GetItemsStockSnapshotUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  setup = await build(GetItemsStockSnapshotUseCase, [
    { provide: 'IStockRepository', useValue: stock },
  ]);
});

describe('execute', () => {
  it('SHOULD read the unique ids once and pass the readable owners', async () => {
    stock.findSnapshots.mockResolvedValue([{ id: 'a' }]);

    const result = await setup.execute({ accessibleOwners, itemIds: ['a', 'a', 'b'] });

    expect(result).toEqual([{ id: 'a' }]);
    expect(stock.findSnapshots).toHaveBeenCalledTimes(1);
    expect(stock.findSnapshots).toHaveBeenCalledWith(['a', 'b'], accessibleOwners);
  });

  it('SHOULD not read WHEN there is no id', async () => {
    expect(await setup.execute({ itemIds: [] })).toEqual([]);
    expect(stock.findSnapshots).not.toHaveBeenCalled();
  });

  it('SHOULD read without an owner filter WHEN none is given', async () => {
    await setup.execute({ itemIds: ['a'] });

    expect(stock.findSnapshots).toHaveBeenCalledWith(['a'], undefined);
  });
});
