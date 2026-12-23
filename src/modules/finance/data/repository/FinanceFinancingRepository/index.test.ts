import { mocks, setup, spies } from './index.mocks';

const createParams = {
  accountId: 'account-1',
  amortizationMode: 'REDUCE_TERM' as const,
  categoryId: 'category-1',
  fees: [
    { amount: 6230, name: 'Admin' },
    { amount: 2500, name: 'Insurance' },
  ],
  installments: 119,
  name: 'Apartment',
  owner: mocks.access.owner,
  ownerId: 'user-1',
  paymentDay: 10,
  principal: 17850000,
  rateUnit: 'YEAR' as const,
  rateValue: 10.5,
  startMonth: '2027-01',
};

it('SHOULD create a financing with positioned fees, a bigint principal and a first-of-month date', async () => {
  spies.datasource.create.mockResolvedValue({});

  await expect(setup.createFinancing(createParams)).resolves.toBe(mocks.entity);
  expect(spies.datasource.create).toHaveBeenCalledWith(
    expect.objectContaining({
      fees: [
        { amount: 6230, name: 'Admin', position: 0 },
        { amount: 2500, name: 'Insurance', position: 1 },
      ],
      principal: BigInt(17850000),
      start_month: new Date('2027-01-01T00:00:00.000Z'),
    }),
  );
});

it('SHOULD map only the columns that were passed on update', async () => {
  spies.datasource.update.mockResolvedValue({});

  await setup.updateFinancing('financing-1', { name: 'New' });
  expect(spies.datasource.update).toHaveBeenLastCalledWith(
    'financing-1',
    expect.objectContaining({
      fees: undefined,
      name: 'New',
      principal: undefined,
      start_month: undefined,
    }),
  );

  await setup.updateFinancing('financing-1', {
    fees: [{ amount: 1, name: 'A' }],
    principal: 5,
    startMonth: '2027-02',
  });
  expect(spies.datasource.update).toHaveBeenLastCalledWith(
    'financing-1',
    expect.objectContaining({
      fees: [{ amount: 1, name: 'A', position: 0 }],
      principal: BigInt(5),
      start_month: new Date('2027-02-01T00:00:00.000Z'),
    }),
  );
});

it('SHOULD create events, converting the balance AND the date', async () => {
  spies.datasource.createEvent.mockResolvedValue({});

  await expect(
    setup.createFinancingEvent({
      balance: 100,
      date: '2027-01-20',
      financingId: 'financing-1',
      kind: 'BALANCE_ADJUSTMENT',
    }),
  ).resolves.toBe(mocks.event);
  expect(spies.datasource.createEvent).toHaveBeenCalledWith(
    expect.objectContaining({ balance: BigInt(100), date: new Date('2027-01-20T00:00:00.000Z') }),
  );
  await setup.createFinancingEvent({ date: '2027-01-20', financingId: 'f', kind: 'TERM_CHANGE' });
  expect(spies.datasource.createEvent).toHaveBeenLastCalledWith(
    expect.objectContaining({ balance: null }),
  );
});

it('SHOULD read financings and events through the mapper AND answer undefined when missing', async () => {
  spies.datasource.findById.mockResolvedValueOnce({}).mockResolvedValueOnce(null);
  spies.datasource.findEventById.mockResolvedValueOnce({}).mockResolvedValueOnce(null);
  spies.datasource.findByOwners.mockResolvedValue([{}]);
  spies.datasource.findActive.mockResolvedValue([{}]);
  spies.datasource.findEvents.mockResolvedValue([{}]);
  spies.datasource.findPayments.mockResolvedValue([{}]);

  await expect(setup.findFinancingById('a')).resolves.toBe(mocks.entity);
  await expect(setup.findFinancingById('b')).resolves.toBeUndefined();
  await expect(setup.findFinancingEventById('a')).resolves.toBe(mocks.event);
  await expect(setup.findFinancingEventById('b')).resolves.toBeUndefined();
  await expect(setup.findFinancingsByOwners([mocks.access])).resolves.toEqual([mocks.entity]);
  expect(spies.datasource.findByOwners).toHaveBeenCalledWith([
    { owner: mocks.access.owner, owner_id: 'user-1' },
  ]);
  await expect(setup.findActiveFinancings()).resolves.toEqual([mocks.entity]);
  await expect(setup.findFinancingEvents(['a'])).resolves.toEqual([mocks.event]);
  await expect(setup.findFinancingPayments(['a'])).resolves.toHaveLength(1);
});

it('SHOULD delegate counts, deletes and the unlink', async () => {
  spies.datasource.count.mockResolvedValue(2);
  spies.datasource.deleteByOwner.mockResolvedValue(3);
  spies.datasource.findTransactionFinancingId.mockResolvedValue('financing-1');

  await expect(setup.countFinancingsByOwner(mocks.access)).resolves.toBe(2);
  await expect(setup.deleteFinancingsByOwner(mocks.access)).resolves.toBe(3);
  await expect(setup.findFinancingIdOfTransaction('t1')).resolves.toBe('financing-1');
  await setup.deleteFinancing('financing-1');
  await setup.deleteFinancingEvent('event-1');
  await setup.unlinkTransactionFromFinancing('t1');
  expect(spies.datasource.deleteById).toHaveBeenCalledWith('financing-1');
  expect(spies.datasource.deleteEvent).toHaveBeenCalledWith('event-1');
  expect(spies.datasource.unlinkTransaction).toHaveBeenCalledWith('t1');
});

it('SHOULD store the fixed installment amount as a bigint on create, update AND PAYMENT_CHANGE (spec 171)', async () => {
  spies.datasource.create.mockResolvedValue({});
  spies.datasource.update.mockResolvedValue({});
  spies.datasource.createEvent.mockResolvedValue({});

  await setup.createFinancing({
    ...createParams,
    installmentAmount: 300000,
    termKind: 'FIXED_INSTALLMENT',
  });
  expect(spies.datasource.create).toHaveBeenLastCalledWith(
    expect.objectContaining({ installment_amount: BigInt(300000), term_kind: 'FIXED_INSTALLMENT' }),
  );
  await setup.updateFinancing('financing-1', { installmentAmount: null, termKind: 'SAC' });
  expect(spies.datasource.update).toHaveBeenLastCalledWith(
    'financing-1',
    expect.objectContaining({ installment_amount: null, term_kind: 'SAC' }),
  );
  await setup.createFinancingEvent({
    date: '2027-01-20',
    financingId: 'f',
    installmentAmount: 350000,
    kind: 'PAYMENT_CHANGE',
  });
  expect(spies.datasource.createEvent).toHaveBeenLastCalledWith(
    expect.objectContaining({ installment_amount: BigInt(350000), kind: 'PAYMENT_CHANGE' }),
  );
});
