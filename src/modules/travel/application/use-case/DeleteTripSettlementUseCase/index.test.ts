import { settlementSpies, setup } from './index.mocks';

describe('execute', () => {
  it('SHOULD delete the settlement', async () => {
    settlementSpies.delete.mockResolvedValue(true);

    await setup.execute({ id: 'settlement-1' });

    expect(settlementSpies.delete).toHaveBeenCalledWith('settlement-1');
  });
});
