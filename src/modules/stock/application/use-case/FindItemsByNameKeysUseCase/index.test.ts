import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { build, stockRepositoryMock } from '@stock/application/mocks/stock.mocks';

import { FindItemsByNameKeysUseCase } from './index';

const stock = stockRepositoryMock();
let setup: FindItemsByNameKeysUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  setup = await build(FindItemsByNameKeysUseCase, [
    { provide: 'IStockRepository', useValue: stock },
  ]);
});

describe('execute', () => {
  it('SHOULD hand the names to ONE repository read (the key is computed in SQL)', async () => {
    stock.findByNameKeys.mockResolvedValue([{ description: 'Ração', id: 'a', unit: 'kilogram' }]);

    const result = await setup.execute({
      names: ['racao', ' RAÇÃO '],
      owner: OwnerType.FAMILY,
      ownerId: 'family-id',
    });

    expect(result).toHaveLength(1);
    expect(stock.findByNameKeys).toHaveBeenCalledTimes(1);
    expect(stock.findByNameKeys).toHaveBeenCalledWith('FAMILY', 'family-id', ['racao', ' RAÇÃO ']);
  });
});
