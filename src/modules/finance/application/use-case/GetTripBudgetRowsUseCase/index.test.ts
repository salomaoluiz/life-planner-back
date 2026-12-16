import { TransactionType } from '@finance/domain/enum';

import { mocks, setup } from './index.mocks';

describe('execute', () => {
  it('SHOULD sum spent per category, subtracting incomes AND skipping transfer sides', async () => {
    mocks.tripRepository.findRows.mockResolvedValue([
      mocks.row({ value: 1000 }),
      mocks.row({ type: TransactionType.INCOME, value: 300 }),
      mocks.row({ systemKey: mocks.SystemCategoryKey.TRANSFER_OUT, value: 9999 }),
    ]);

    const result = await setup.execute(mocks.input);

    expect(result).toEqual({
      approxMissing: 0,
      sums: [{ categoryId: 'cat-food', estimated: 0, planned: 0, spent: 700, system: false }],
    });
  });

  it('SHOULD mark system rows AND keep estimated BRL rows in the estimated figure', async () => {
    mocks.tripRepository.findRows.mockResolvedValue([
      mocks.row({ amountEstimated: true, value: 500 }),
      mocks.row({
        categoryId: 'cat-fee',
        systemKey: mocks.SystemCategoryKey.TRANSFER_FEE,
        value: 40,
      }),
    ]);

    const result = await setup.execute(mocks.input);

    expect(result.sums).toEqual(
      expect.arrayContaining([
        { categoryId: 'cat-food', estimated: 500, planned: 0, spent: 500, system: false },
        { categoryId: 'cat-fee', estimated: 0, planned: 0, spent: 40, system: true },
      ]),
    );
  });

  it('SHOULD convert a foreign row with its own rate OR the resolved one AND count the rest as missing', async () => {
    const resolveRates = jest
      .fn()
      .mockResolvedValue([{ currency: 'USD', date: '2027-04-13', rate: '5.00' }]);

    mocks.tripRepository.findRows.mockResolvedValue([
      mocks.row({ currency: 'USD', date: '2027-04-13', value: 1000 }),
      mocks.row({ currency: 'EUR', date: '2027-04-13', value: 1000 }),
    ]);

    const result = await setup.execute({ ...mocks.input, resolveRates });

    expect(result.sums[0].spent).toBe(5000);
    expect(result.approxMissing).toBe(1);
    expect(resolveRates).toHaveBeenCalledTimes(1);
  });

  it('SHOULD value a wallet row at its average AND drop the purchase fee row (spec 162)', async () => {
    mocks.tripRepository.findRows.mockResolvedValue([
      mocks.row({ accountId: 'wallet-1', currency: 'USD', value: 5000 }),
      mocks.row({
        categoryId: 'cat-fee',
        systemKey: mocks.SystemCategoryKey.TRANSFER_FEE,
        transferId: 'tr-buy',
        value: 3000,
      }),
    ]);

    const resolveRates = jest.fn();
    const result = await setup.execute({
      ...mocks.input,
      resolveRates,
      wallet: { purchaseTransferIds: ['tr-buy'], walletRates: { 'wallet-1': '5.593333' } },
    });

    expect(resolveRates).not.toHaveBeenCalled();
    expect(result.sums).toEqual([
      { categoryId: 'cat-food', estimated: 0, planned: 0, spent: 27967, system: false },
    ]);
  });

  it('SHOULD add projected card purchases and recurrence projections to planned', async () => {
    mocks.tripRepository.findRows.mockResolvedValue([mocks.row({ projected: true, value: 700 })]);
    mocks.projections.execute.mockResolvedValue([
      {
        category: { id: 'cat-food' },
        currency: 'BRL',
        date: '2027-04-20',
        type: TransactionType.EXPENSE,
        value: 200,
      },
    ]);

    const result = await setup.execute(mocks.input);

    expect(result.sums).toEqual([
      { categoryId: 'cat-food', estimated: 0, planned: 900, spent: 0, system: false },
    ]);
  });

  it('SHOULD not read rates when every row is BRL', async () => {
    const resolveRates = jest.fn();

    mocks.tripRepository.findRows.mockResolvedValue([mocks.row()]);
    await setup.execute({ ...mocks.input, resolveRates });

    expect(resolveRates).not.toHaveBeenCalled();
  });

  it('SHOULD return the effective sums per category and day only WHEN byDate is asked', async () => {
    mocks.tripRepository.findRows.mockResolvedValue([
      mocks.row({ date: '2027-04-13', value: 1000 }),
      mocks.row({ date: '2027-04-13', value: 200 }),
      mocks.row({ date: '2027-04-14', type: TransactionType.INCOME, value: 100 }),
      mocks.row({ date: '2027-04-15', projected: true, value: 700 }),
    ]);

    const plain = await setup.execute(mocks.input);
    const result = await setup.execute({ ...mocks.input, byDate: true });

    expect(plain.dated).toBeUndefined();
    expect(result.dated).toEqual([
      { categoryId: 'cat-food', date: '2027-04-13', spent: 1200, system: false },
      { categoryId: 'cat-food', date: '2027-04-14', spent: -100, system: false },
    ]);
    expect(mocks.tripRepository.findRows).toHaveBeenCalledTimes(2);
  });

  it('SHOULD return every effective row in BRL with its payer when asked for the detail', async () => {
    mocks.tripRepository.findRows.mockResolvedValue([
      mocks.row({ value: 1000 }),
      mocks.row({ type: TransactionType.INCOME, value: 300 }),
      mocks.row({ projected: true, value: 777 }),
    ]);

    const result = await setup.execute({ ...mocks.input, detail: true });

    expect(result.detail).toEqual([
      expect.objectContaining({ brl: 1000, original: 1000, ownerId: 'user-id', system: false }),
      expect.objectContaining({ brl: -300, original: -300 }),
    ]);
  });
});
