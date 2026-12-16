import { GetTripPurchasesUseCase } from './index';

const repository = { findTripTransfers: jest.fn() };
const useCase = new GetTripPurchasesUseCase(repository as never);

beforeEach(() => jest.resetAllMocks());

describe('GetTripPurchasesUseCase', () => {
  it('SHOULD map the trip transfers of the wallets with the fee as 0 WHEN there is none', async () => {
    repository.findTripTransfers.mockResolvedValue([
      {
        amountIn: 50000,
        amountOut: 278000,
        currencyIn: 'USD',
        currencyOut: 'BRL',
        dateOut: '2026-12-15',
        fee: 3000,
        fromAccountId: 'acc-brl',
        id: 't-1',
        toAccountId: 'wallet-1',
      },
      {
        amountIn: null,
        amountOut: 1000,
        currencyIn: 'USD',
        currencyOut: 'BRL',
        dateOut: '2026-12-16',
        fee: null,
        fromAccountId: 'acc-brl',
        id: 't-2',
        toAccountId: 'wallet-1',
      },
    ]);

    const result = await useCase.execute({ accountIds: ['wallet-1'], tripId: 'trip-1' });

    expect(repository.findTripTransfers).toHaveBeenCalledWith('trip-1', ['wallet-1']);
    expect(result).toEqual([
      expect.objectContaining({ amountIn: 50000, date: '2026-12-15', fee: 3000, id: 't-1' }),
      expect.objectContaining({ amountIn: null, fee: 0, id: 't-2' }),
    ]);
  });
});
