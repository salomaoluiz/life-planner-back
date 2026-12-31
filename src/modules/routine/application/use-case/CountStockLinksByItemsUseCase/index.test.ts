import { setup, stockSpies } from './index.mocks';

describe('CountStockLinksByItemsUseCase', () => {
  it('SHOULD count the active links per item in one grouped read (AC 171)', async () => {
    stockSpies.countByItems.mockResolvedValue(new Map([['i1', 2]]));

    const counts = await setup.execute({ itemIds: ['i1', 'i2'] });

    expect(counts.get('i1')).toBe(2);
    expect(counts.has('i2')).toBe(false);
    expect(stockSpies.countByItems).toHaveBeenCalledWith(['i1', 'i2']);
  });

  it('SHOULD refuse an empty item id', async () => {
    await expect(setup.execute({ itemIds: [''] })).rejects.toBeDefined();
  });
});
