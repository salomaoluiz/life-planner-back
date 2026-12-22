import { repositories, setup, TODAY } from './index.mocks';

it('SHOULD sync every distinct financing once AND skip unknown ids', async () => {
  repositories.financing.findFinancingById
    .mockResolvedValueOnce({ id: 'a' })
    .mockResolvedValueOnce(undefined);

  await setup.execute({ financingIds: ['a', 'a', 'b'], locale: 'en-US', today: TODAY });

  expect(repositories.financing.findFinancingById).toHaveBeenCalledTimes(2);
  expect(repositories.state.sync).toHaveBeenCalledTimes(1);
  expect(repositories.state.sync).toHaveBeenCalledWith({ id: 'a' }, TODAY, 'en-US');
});
