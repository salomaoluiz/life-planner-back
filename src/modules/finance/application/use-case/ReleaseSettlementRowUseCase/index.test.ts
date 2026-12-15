import { setup, spies } from './index.mocks';

describe('execute', () => {
  it('SHOULD release the row back to its previous category', async () => {
    await setup.execute({ previousCategoryId: 'category-1', transactionId: 'row-1' });

    expect(spies.releaseRow).toHaveBeenCalledWith({
      id: 'row-1',
      previousCategoryId: 'category-1',
    });
  });
});
