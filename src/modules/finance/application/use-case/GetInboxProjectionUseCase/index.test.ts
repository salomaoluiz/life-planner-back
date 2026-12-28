import { mocks, setup } from './index.mocks';

const base = { accessibleOwners: mocks.accessibleOwners, today: '2026-12-17' };

describe('execute', () => {
  it('SHOULD place a past item on today with its signed amount', async () => {
    const result = await setup.execute(base);

    expect(result).toEqual([
      expect.objectContaining({
        accountId: 'account-1',
        countsInBalance: true,
        effectiveDate: '2026-12-17',
        signed: -10000,
      }),
    ]);
  });

  it('SHOULD skip archived families WHEN no owner is picked (All view)', async () => {
    await setup.execute(base);

    expect(mocks.inboxRepository.findOpenInboxItems).toHaveBeenCalledWith([
      mocks.personal,
      mocks.family,
    ]);
  });

  it('SHOULD narrow to the picked owner', async () => {
    await setup.execute({ ...base, ownerIds: ['family-1'] });

    expect(mocks.inboxRepository.findOpenInboxItems).toHaveBeenCalledWith([mocks.family]);
  });

  it('SHOULD read nothing WHEN the switch is off', async () => {
    await expect(setup.execute({ ...base, includeInbox: false })).resolves.toEqual([]);
    expect(mocks.inboxRepository.findOpenInboxItems).not.toHaveBeenCalled();
  });

  it('SHOULD ignore items in a non-BRL view (AC 13) AND count them in BRL', async () => {
    await expect(setup.execute({ ...base, currency: 'USD' })).resolves.toEqual([]);
    expect(mocks.inboxRepository.findOpenInboxItems).not.toHaveBeenCalled();
    await expect(setup.execute({ ...base, currency: 'BRL' })).resolves.toHaveLength(1);
  });

  it('SHOULD read nothing WHEN the picked owner is not accessible', async () => {
    await expect(setup.execute({ ...base, ownerIds: ['stranger'] })).resolves.toEqual([]);
    expect(mocks.inboxRepository.findOpenInboxItems).not.toHaveBeenCalled();
  });
});

describe('goal items (spec 168 FR 17)', () => {
  it('SHOULD recalculate the goal items of the owners before reading', async () => {
    await setup.execute(base);

    expect(mocks.goalItemsGate.run).toHaveBeenCalledWith(
      [mocks.personal, mocks.family],
      '2026-12-17',
    );
  });

  it('SHOULD not recalculate WHEN the view reads no inbox', async () => {
    await setup.execute({ ...base, includeInbox: false });

    expect(mocks.goalItemsGate.run).not.toHaveBeenCalled();
  });
});

describe('upcoming items (spec 172 FR 16)', () => {
  const reaching = { ...base, includeUpcoming: true, until: '2027-03-31' };

  it('SHOULD append the upcoming items as projected values WHEN the request reaches a later month', async () => {
    const result = await setup.execute({ ...reaching, locale: 'en-US' });

    expect(mocks.upcomingUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      locale: 'en-US',
      months: 3,
      ownerIds: undefined,
      today: '2026-12-17',
    });
    expect(result).toHaveLength(2);
    expect(result[1]).toMatchObject({
      countsInBalance: true,
      effectiveDate: '2027-01-10',
      id: mocks.upcomingItem.key,
      key: mocks.upcomingItem.key,
      outsideTotals: false,
      signed: -393610,
      upcoming: mocks.upcomingItem,
    });
    expect(result[1].item).toBeUndefined();
  });

  it('SHOULD NOT read upcoming WHEN the flag is off OR the request stays in the current month', async () => {
    await setup.execute({ ...base, until: '2027-03-31' });
    await setup.execute({ ...base, includeUpcoming: true });
    await setup.execute({ ...base, includeUpcoming: true, until: '2026-12-31' });
    await setup.execute({ ...base, includeUpcoming: true, until: '2026-05-31' });

    expect(mocks.upcomingUseCase.execute).not.toHaveBeenCalled();
  });

  it('SHOULD cap the horizon at 12 months', async () => {
    await setup.execute({ ...reaching, until: '2030-12-31' });

    expect(mocks.upcomingUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ months: 12 }),
    );
  });

  it('SHOULD read nothing, upcoming included, WHEN the switch is off OR the view is not BRL', async () => {
    await expect(setup.execute({ ...reaching, includeInbox: false })).resolves.toEqual([]);
    await expect(setup.execute({ ...reaching, currency: 'USD' })).resolves.toEqual([]);
    expect(mocks.upcomingUseCase.execute).not.toHaveBeenCalled();
  });
});
