import { setup, spies } from './index.mocks';

describe('execute', () => {
  it('SHOULD delete the row of a CREATE settlement', async () => {
    await setup.execute({ transactionId: 'row-1' });

    expect(spies.deleteRow).toHaveBeenCalledWith('row-1');
  });
});
