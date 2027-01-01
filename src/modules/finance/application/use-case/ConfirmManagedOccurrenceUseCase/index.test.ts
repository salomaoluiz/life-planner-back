import { mocks, setup } from './index.mocks';

const input = {
  accessibleOwners: mocks.accessibleOwners,
  doneOn: '2027-03-12',
  taskId: 'task-1',
  today: '2027-03-12',
};

describe('ConfirmManagedOccurrenceUseCase', () => {
  it('SHOULD make the open occurrence a real unpaid row dated on doneOn (account), effective and with its number', async () => {
    await expect(setup.execute(input)).resolves.toEqual({
      currency: 'BRL',
      date: '2027-03-12',
      reused: false,
      rowId: 'row-1',
      value: 35_000,
    });

    expect(mocks.recurrenceRepository.createOccurrence).toHaveBeenCalledWith({
      date: '2027-03-12',
      invoiceMonth: undefined,
      number: 4,
      paid: false,
      projected: false,
      recurrenceId: 'series-1',
    });
    expect(mocks.gate.invalidate).toHaveBeenCalledWith(['user-id']);
  });

  it('SHOULD land a card row on the first invoice without a payment record AND never fail for a paid one', async () => {
    mocks.ensureConsistency.execute.mockResolvedValue({ card: { closingDay: 10, id: 'card-1' } });
    mocks.invoicePayment.findByCardIds.mockResolvedValue([{ invoiceMonth: '2027-04' }]);

    await setup.execute({ ...input, doneOn: '2027-03-12' });

    // 12 Mar after the closing day 10 is the April invoice, which is paid: the next open one is May.
    expect(mocks.recurrenceRepository.createOccurrence).toHaveBeenCalledWith(
      expect.objectContaining({ invoiceMonth: '2027-05', paid: undefined, projected: false }),
    );
  });

  it('SHOULD reuse an occurrence already made real (edited Only this one) AND create no row', async () => {
    mocks.recurrenceRepository.findFutureNumbers.mockResolvedValue([
      { occurrenceNumber: 4, recurrenceId: 'series-1' },
    ]);

    await expect(setup.execute(input)).resolves.toEqual({ reused: true });
    expect(mocks.recurrenceRepository.createOccurrence).not.toHaveBeenCalled();
  });

  it('SHOULD answer null WHEN the task has no active plan AND refuse a done day in the future', async () => {
    mocks.recurrenceRepository.findActiveManagedByTaskId.mockResolvedValue(undefined);
    await expect(setup.execute(input)).resolves.toBeNull();

    mocks.recurrenceRepository.findActiveManagedByTaskId.mockResolvedValue(mocks.series);
    await expect(setup.execute({ ...input, doneOn: '2027-03-13' })).rejects.toThrow(
      'The done day cannot be in the future',
    );
    expect(mocks.recurrenceRepository.createOccurrence).not.toHaveBeenCalled();
  });

  it('SHOULD answer null WHEN the caller cannot access the series owner', async () => {
    await expect(
      setup.execute({ ...input, accessibleOwners: [{ owner: 'USER' as never, ownerId: 'other' }] }),
    ).resolves.toBeNull();
  });
});
