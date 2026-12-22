import { setup, spies } from './index.mocks';

const where = { owner: 'USER', owner_id: 'user-id' };

it('SHOULD delete the referencing rows first, then everything of ONE owner in ONE transaction AND return the total', async () => {
  const order: string[] = [];

  spies.transactionDeleteMany.mockImplementation(async (args: { where: object }) => {
    order.push(`tx:${JSON.stringify(args.where)}`);

    return { count: 2 };
  });
  spies.prepaymentUpdateMany.mockImplementation(async () => {
    order.push('prepayment:unlink');

    return { count: 1 };
  });
  spies.prepaymentDeleteMany.mockImplementation(async () => {
    order.push('prepayment:delete');

    return { count: 1 };
  });
  spies.paymentDeleteMany.mockImplementation(async () => {
    order.push('payment');

    return { count: 1 };
  });
  spies.splitDeleteMany.mockImplementation(async () => {
    order.push('split');

    return { count: 2 };
  });
  spies.transferDeleteMany.mockImplementation(async () => {
    order.push('transfer');

    return { count: 1 };
  });
  spies.recurrenceDeleteMany.mockImplementation(async () => {
    order.push('recurrence');

    return { count: 1 };
  });
  spies.planDeleteMany.mockImplementation(async () => {
    order.push('plan');

    return { count: 1 };
  });
  spies.creditCardDeleteMany.mockResolvedValue({ count: 1 });
  spies.categoryDeleteMany.mockResolvedValue({ count: 3 });
  spies.accountDeleteMany.mockResolvedValue({ count: 2 });
  spies.tagDeleteMany.mockResolvedValue({ count: 5 });
  spies.inboxDeleteMany.mockResolvedValue({ count: 1 });
  spies.financingDeleteMany.mockResolvedValue({ count: 1 });
  spies.goalDeleteMany.mockResolvedValue({ count: 1 });
  spies.inboxVersionDeleteMany.mockResolvedValue({ count: 1 });
  spies.reinvestmentSettingsDeleteMany.mockResolvedValue({ count: 1 });

  const result = await setup.deleteAllByOwner({ owner: 'USER', owner_id: 'user-id' });

  expect(order.map((step) => step.slice(0, 18))).toEqual([
    'tx:{"paid_from_tra',
    'tx:{"owner":"USER"',
    'prepayment:unlink',
    'tx:{"owner":"USER"',
    'prepayment:delete',
    'payment',
    'tx:{"owner":"USER"',
    'split',
    'transfer',
    'recurrence',
    'plan',
  ]);
  expect(spies.inboxDeleteMany).toHaveBeenCalledWith({ where });
  expect(spies.financingDeleteMany).toHaveBeenCalledWith({ where });
  expect(spies.goalDeleteMany).toHaveBeenCalledWith({ where });
  expect(spies.reinvestmentSettingsDeleteMany).toHaveBeenCalledWith({ where });
  expect(spies.inboxVersionDeleteMany).toHaveBeenCalledWith({ where });
  expect(spies.prepaymentUpdateMany).toHaveBeenCalledWith({
    data: { discount_transaction_id: null },
    where,
  });
  expect(spies.transactionDeleteMany).toHaveBeenNthCalledWith(1, {
    where: { paid_from_transaction: { is: where } },
  });
  expect(spies.transactionDeleteMany).toHaveBeenNthCalledWith(4, { where });
  expect(result).toBe(2 * 4 + 1 + 1 + 1 + 1 + 1 + 1 + 2 + 1 + 3 + 5 + 2 + 1 + 1 + 1 + 1 + 1);
  expect(spies.tagDeleteMany).toHaveBeenCalledWith({ where });
  // fix-11: the split headers go after the transactions and before the recurrences, cards and accounts they restrict.
  expect(spies.splitDeleteMany).toHaveBeenCalledWith({ where });
  expect(spies.splitDeleteMany.mock.invocationCallOrder[0]).toBeGreaterThan(
    spies.transactionDeleteMany.mock.invocationCallOrder[3],
  );
  expect(spies.splitDeleteMany.mock.invocationCallOrder[0]).toBeLessThan(
    spies.recurrenceDeleteMany.mock.invocationCallOrder[0],
  );
  expect(spies.transferDeleteMany).toHaveBeenCalledWith({
    where: {
      OR: [
        { from_account: { is: where } },
        { to_account: { is: where } },
        { recurrence: { is: where } },
      ],
      transactions: { none: {} },
    },
  });
  expect(spies.transferDeleteMany.mock.invocationCallOrder[0]).toBeLessThan(
    spies.recurrenceDeleteMany.mock.invocationCallOrder[0],
  );
  expect(spies.splitDeleteMany.mock.invocationCallOrder[0]).toBeLessThan(
    spies.creditCardDeleteMany.mock.invocationCallOrder[0],
  );
  // Spec 090: the card rows of this owner on another owner's card are read first and refreshed before the cards go.
  expect(spies.invoiceTotalsKeysWhere).toHaveBeenCalledWith(expect.anything(), {
    credit_card: { is: { NOT: where } },
    OR: [{ paid_from_transaction: { is: where } }, where],
  });
  expect(spies.refreshInvoiceTotals).toHaveBeenCalledTimes(1);
  expect(spies.refreshInvoiceTotals.mock.invocationCallOrder[0]).toBeLessThan(
    spies.creditCardDeleteMany.mock.invocationCallOrder[0],
  );
});

it('SHOULD return 0 WHEN the owner has nothing (second call of a retry)', async () => {
  [
    spies.transactionDeleteMany,
    spies.prepaymentUpdateMany,
    spies.prepaymentDeleteMany,
    spies.paymentDeleteMany,
    spies.planDeleteMany,
    spies.splitDeleteMany,
    spies.transferDeleteMany,
    spies.creditCardDeleteMany,
    spies.categoryDeleteMany,
    spies.accountDeleteMany,
    spies.financingDeleteMany,
    spies.goalDeleteMany,
    spies.inboxDeleteMany,
    spies.inboxVersionDeleteMany,
    spies.reinvestmentSettingsDeleteMany,
  ].forEach((spy) => spy.mockResolvedValue({ count: 0 }));

  expect(await setup.deleteAllByOwner({ owner: 'FAMILY', owner_id: 'family-id' })).toBe(0);
});

it('SHOULD propagate a failure (Prisma rolls everything back)', async () => {
  spies.transactionDeleteMany.mockRejectedValueOnce(new Error('fk violation'));

  await expect(setup.deleteAllByOwner({ owner: 'USER', owner_id: 'user-id' })).rejects.toThrow(
    'fk violation',
  );
});
