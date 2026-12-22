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
