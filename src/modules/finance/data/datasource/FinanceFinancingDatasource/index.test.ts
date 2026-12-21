import { setup, spies } from './index.mocks';

const fees = [{ amount: 8730, name: 'Admin', position: 0 }];
const createParams = {
  account_id: 'account-1',
  amortization_mode: 'REDUCE_INSTALLMENT' as const,
  category_id: 'category-1',
  fees,
  installments: 10,
  name: 'Car',
  owner: 'USER' as const,
  owner_id: 'user-1',
  payment_day: 5,
  principal: BigInt(100),
  rate_unit: 'MONTH' as const,
  rate_value: 1.49,
  start_month: new Date('2027-01-01T00:00:00.000Z'),
};

it('SHOULD create a financing with its fees in one nested write', async () => {
  spies.financingCreate.mockResolvedValue({ id: 'f1' });

  await expect(setup.create(createParams)).resolves.toEqual({ id: 'f1' });
  expect(spies.financingCreate).toHaveBeenCalledWith({
    data: { ...createParams, fees: { create: fees } },
    include: { fees: { orderBy: { position: 'asc' } } },
  });
});

it('SHOULD replace the fees only when they are passed on update', async () => {
  spies.financingUpdate.mockResolvedValue({ id: 'f1' });

  await setup.update('f1', { name: 'New' });
  expect(spies.financingUpdate).toHaveBeenLastCalledWith(
    expect.objectContaining({ data: { name: 'New' }, where: { id: 'f1' } }),
  );

  await setup.update('f1', { fees });
  expect(spies.financingUpdate).toHaveBeenLastCalledWith(
    expect.objectContaining({ data: { fees: { create: fees, deleteMany: {} } } }),
  );
});

it('SHOULD read by owners, skipping the read without owners', async () => {
  spies.financingFindMany.mockResolvedValue([{ id: 'f1' }]);

  await expect(setup.findByOwners([{ owner: 'USER', owner_id: 'user-1' }])).resolves.toHaveLength(
    1,
  );
  expect(spies.financingFindMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: { OR: [{ owner: 'USER', owner_id: 'user-1' }] } }),
  );
  await expect(setup.findByOwners([])).resolves.toEqual([]);
  expect(spies.financingFindMany).toHaveBeenCalledTimes(1);
});

it('SHOULD read the active financings, one by id, count and delete by owner', async () => {
  spies.financingFindMany.mockResolvedValue([]);
  spies.financingFindUnique.mockResolvedValue(null);
  spies.financingCount.mockResolvedValue(2);
  spies.financingDeleteMany.mockResolvedValue({ count: 3 });

  await setup.findActive();
  expect(spies.financingFindMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: { archived_at: null } }),
  );
  await expect(setup.findById('f1')).resolves.toBeNull();
  await expect(setup.count('USER', 'user-1')).resolves.toBe(2);
  await expect(setup.deleteByOwner('USER', 'user-1')).resolves.toBe(3);
  await setup.deleteById('f1');
  expect(spies.financingDeleteMany).toHaveBeenLastCalledWith({ where: { id: 'f1' } });
});

it('SHOULD write and read events, skipping the read without financings', async () => {
  spies.eventCreate.mockResolvedValue({ id: 'e1' });
  spies.eventFindMany.mockResolvedValue([{ id: 'e1' }]);
  spies.eventFindUnique.mockResolvedValue({ id: 'e1' });

  await setup.createEvent({
    date: new Date('2027-01-01T00:00:00.000Z'),
    financing_id: 'f1',
    installments: 10,
    kind: 'TERM_CHANGE',
  });
  expect(spies.eventCreate).toHaveBeenCalledTimes(1);
  await expect(setup.findEvents(['f1'])).resolves.toEqual([{ id: 'e1' }]);
  await expect(setup.findEvents([])).resolves.toEqual([]);
  await expect(setup.findEventById('e1')).resolves.toEqual({ id: 'e1' });
  await setup.deleteEvent('e1');
  expect(spies.eventDeleteMany).toHaveBeenCalledWith({ where: { id: 'e1' } });
});

it('SHOULD read only paid BRL expense rows as payments', async () => {
  spies.transactionFindMany.mockResolvedValue([]);

  await setup.findPayments(['f1']);
  expect(spies.transactionFindMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { currency: 'BRL', financing_id: { in: ['f1'] }, paid: true, type: 'EXPENSE' },
    }),
  );
  await expect(setup.findPayments([])).resolves.toEqual([]);
  expect(spies.transactionFindMany).toHaveBeenCalledTimes(1);
});

it('SHOULD read the financing of a transaction AND unlink it', async () => {
  spies.transactionFindUnique.mockResolvedValueOnce({ financing_id: 'f1' });
  spies.transactionFindUnique.mockResolvedValueOnce(null);

  await expect(setup.findTransactionFinancingId('t1')).resolves.toBe('f1');
  await expect(setup.findTransactionFinancingId('t2')).resolves.toBeNull();
  await setup.unlinkTransaction('t1');
  expect(spies.transactionUpdateMany).toHaveBeenCalledWith({
    data: { financing_id: null, financing_month: null },
    where: { id: 't1' },
  });
});
