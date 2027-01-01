import { mocks, setup } from './index.mocks';

const input = { accessibleOwners: mocks.accessibleOwners, rowId: 'row-1', today: '2027-03-12' };

describe('DeleteManagedOccurrenceRowUseCase', () => {
  it('SHOULD delete an unpaid row (its occurrence is projected again) WITHOUT hiding its number', async () => {
    await setup.execute(input);

    expect(mocks.transactionRepository.deleteTransaction).toHaveBeenCalledWith('row-1');
    expect(mocks.gate.invalidate).toHaveBeenCalledWith(['user-id']);
  });

  it('SHOULD answer 409 EXPENSE_ROW_PAID with the row id AND delete nothing WHEN the row is paid', async () => {
    mocks.resolve.execute.mockResolvedValue([{ ...mocks.row, paid: true }]);

    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'EXPENSE_ROW_PAID', rowId: 'row-1' },
      status: 409,
    });
    expect(mocks.transactionRepository.deleteTransaction).not.toHaveBeenCalled();
  });

  it('SHOULD resolve a card row by its invoice (the card path of the paid status)', async () => {
    await setup.execute(input);

    expect(mocks.resolve.execute).toHaveBeenCalledWith({
      today: '2027-03-12',
      transactions: [mocks.row],
    });
  });

  it('SHOULD be idempotent for a row that is gone AND never touch a row of another owner', async () => {
    mocks.transactionRepository.findTransactionById.mockResolvedValue(undefined);
    await expect(setup.execute(input)).resolves.toBeUndefined();
    expect(mocks.transactionRepository.deleteTransaction).not.toHaveBeenCalled();

    mocks.transactionRepository.findTransactionById.mockResolvedValue({
      ...mocks.row,
      ownerId: 'other',
    });
    await expect(setup.execute(input)).rejects.toThrow();
    expect(mocks.transactionRepository.deleteTransaction).not.toHaveBeenCalled();
  });
});
