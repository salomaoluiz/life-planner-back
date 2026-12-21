import { resolveFinancingContext } from './financing.service';
import { mocks, setup, useCases } from './financing.service.mocks';

const ctx = mocks.context;

describe('resolveFinancingContext', () => {
  it('SHOULD default to pt-BR and a São Paulo date AND keep what the client sent', () => {
    expect(resolveFinancingContext({}).locale).toBe('pt-BR');
    expect(resolveFinancingContext({}).today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(resolveFinancingContext({ locale: 'en-US', today: '2027-02-01' })).toEqual({
      locale: 'en-US',
      today: '2027-02-01',
    });
  });
});

describe('writes', () => {
  it('SHOULD resolve the access once and answer the financing detail', async () => {
    const detail = await setup.create(
      'user-1',
      { accountId: 'a', categoryId: 'c', name: 'Car', owner: 'USER', ownerId: 'user-1' } as never,
      ctx,
    );

    expect(useCases.create.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibleOwners: mocks.owners,
        today: ctx.today,
        userId: 'user-1',
      }),
    );
    expect(detail).toMatchObject({ id: 'financing-1', installments: 25 });
  });

  it('SHOULD update, adjust, change the term AND delete an event with the same shape', async () => {
    await expect(setup.update('user-1', 'financing-1', {}, ctx)).resolves.toMatchObject({
      id: 'financing-1',
    });
    await expect(
      setup.adjustBalance('user-1', 'financing-1', { balance: 1, date: '2027-01-10' }, ctx),
    ).resolves.toMatchObject({ id: 'financing-1' });
    await expect(
      setup.changeTerm('user-1', 'financing-1', { installments: 10 }, ctx),
    ).resolves.toMatchObject({ id: 'financing-1' });
    await expect(setup.deleteEvent('user-1', 'financing-1', 'event-1', ctx)).resolves.toMatchObject(
      {
        id: 'financing-1',
      },
    );
    expect(useCases.deleteEvent.execute).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: 'event-1', id: 'financing-1' }),
    );
  });

  it('SHOULD amortize and answer the row id with the detail', async () => {
    const result = await setup.amortize(
      'user-1',
      'financing-1',
      { amount: 1000, date: '2027-01-10' },
      ctx,
    );

    expect(result.transactionId).toBe('transaction-1');
    expect(result.financing.id).toBe('financing-1');
  });

  it('SHOULD delete', async () => {
    await setup.delete('user-1', 'financing-1', ctx);

    expect(useCases.delete.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.owners,
      id: 'financing-1',
      today: ctx.today,
    });
  });
});

describe('reads', () => {
  it('SHOULD list summaries with the totals', async () => {
    const list = await setup.findAll('user-1', { ownerIds: ['user-1'], status: 'ACTIVE' }, ctx);

    expect(list.items).toHaveLength(1);
    expect(list.totals).toEqual({ balance: 1, interestPaidYear: 2, nextInstallments: 3 });
    expect(useCases.getAll.execute).toHaveBeenCalledWith(
      expect.objectContaining({ ownerIds: ['user-1'], status: 'ACTIVE' }),
    );
  });

  it('SHOULD answer the detail with the schedule and the first history page', async () => {
    const detail = await setup.findById('user-1', 'financing-1', ctx);

    expect(detail.financing.id).toBe('financing-1');
    expect(detail.history).toEqual({ items: [], nextCursor: null });
    expect(detail.schedule.length).toBeGreaterThan(0);
  });

  it('SHOULD page the history, preview and simulate', async () => {
    await setup.history('user-1', 'financing-1', '30', ctx);
    expect(useCases.history.execute).toHaveBeenCalledWith(
      expect.objectContaining({ cursor: '30', id: 'financing-1' }),
    );
    await expect(setup.preview('user-1', {} as never, ctx)).resolves.toEqual({ rows: [] });
    await expect(setup.simulate('user-1', 'financing-1', { amount: 10 }, ctx)).resolves.toEqual({
      balance: 1,
    });
  });
});
