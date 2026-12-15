import { owners, settlementSpies, setup, splitSpies } from './index.mocks';

const base = { accessibleOwners: owners, travelerIds: ['tr-2'], tripId: 'trip-1' };

describe('execute', () => {
  it('SHOULD remove nothing from the split when the travelers have no shares', async () => {
    splitSpies.findUsage.mockResolvedValue([{ paidCount: 0, shareCount: 0, travelerId: 'tr-2' }]);

    await expect(setup.execute({ ...base, confirm: false })).resolves.toEqual({
      deletedGuestExpenses: 0,
      redistributed: true,
    });
    expect(splitSpies.redistribute).not.toHaveBeenCalled();
  });

  it('SHOULD list who is in shares until the user confirms', async () => {
    splitSpies.findUsage.mockResolvedValue([{ paidCount: 1, shareCount: 3, travelerId: 'tr-2' }]);

    await expect(setup.execute({ ...base, confirm: false })).resolves.toEqual({
      conflicts: [
        { id: 'tr-2', name: 'Guest One', paidCount: 1, settlementCount: 0, shareCount: 3 },
      ],
      redistributed: false,
    });
    expect(splitSpies.redistribute).not.toHaveBeenCalled();
  });

  it('SHOULD redistribute when confirmed AND dissolve a group left with one person', async () => {
    splitSpies.findUsage.mockResolvedValue([{ paidCount: 1, shareCount: 3, travelerId: 'tr-2' }]);
    splitSpies.redistribute.mockResolvedValue({ deletedGuestExpenses: 1, unsharedTargets: 0 });
    splitSpies.findGroups.mockResolvedValue([
      { id: 'g-1', name: 'Pair', position: 0, travelerIds: ['tr-2', 'tr-3'] },
      { id: 'g-2', name: 'Trio', position: 1, travelerIds: ['tr-2', 'tr-4', 'tr-5'] },
    ]);

    const result = await setup.execute({ ...base, confirm: true });

    expect(result).toEqual({ deletedGuestExpenses: 1, redistributed: true });
    expect(splitSpies.redistribute).toHaveBeenCalledWith('trip-1', ['tr-2']);
    expect(splitSpies.replaceGroups).toHaveBeenCalledWith('trip-1', [
      { id: 'g-2', name: 'Trio', travelerIds: ['tr-4', 'tr-5'] },
    ]);
  });

  it('SHOULD find the leaving travelers by what the edit sends', async () => {
    splitSpies.findUsage.mockResolvedValue([]);

    await setup.execute({
      accessibleOwners: owners,
      confirm: false,
      travelers: [{ id: 'tr-1', kind: 'MEMBER', userId: 'user-1' } as never],
      tripId: 'trip-1',
    });

    expect(splitSpies.findUsage).toHaveBeenCalledWith('trip-1', ['tr-2']);
  });

  it('SHOULD leave the groups alone when none changes size', async () => {
    splitSpies.findUsage.mockResolvedValue([{ paidCount: 0, shareCount: 1, travelerId: 'tr-2' }]);
    splitSpies.redistribute.mockResolvedValue({ deletedGuestExpenses: 0, unsharedTargets: 0 });
    splitSpies.findGroups.mockResolvedValue([]);

    await setup.execute({ ...base, confirm: true });

    expect(splitSpies.replaceGroups).not.toHaveBeenCalled();
  });

  it('SHOULD refuse the removal of a traveler on a settlement even when confirmed (spec 160 FR 28)', async () => {
    settlementSpies.countByTravelers.mockResolvedValue(new Map([['tr-2', 2]]));
    splitSpies.findUsage.mockResolvedValue([]);

    await expect(setup.execute({ ...base, confirm: true })).resolves.toEqual({
      conflicts: [
        { id: 'tr-2', name: 'Guest One', paidCount: 0, settlementCount: 2, shareCount: 0 },
      ],
      redistributed: false,
    });
    expect(splitSpies.redistribute).not.toHaveBeenCalled();
  });
});
