import { agendaFixture, reviewOwners } from '@investment/domain/entity/mocks/review.fixture';

import { reviewSpies, setup, unit } from './index.mocks';

const base = { accessibleOwners: reviewOwners, ownerId: 'user-1', today: '2026-12-03' };

function agenda(count: number, next: null | string = null) {
  return Array.from({ length: count }, (_, index) =>
    agendaFixture({ assetId: `a${index}`, nextReviewOn: next }),
  );
}

describe('SetReviewSettingsUseCase', () => {
  it('SHOULD spread every active asset on different days when reviews are turned on', async () => {
    unit.settings.mockResolvedValue({ enabled: false, windowMonths: 6 });
    unit.saveSettings.mockResolvedValue({ enabled: true, windowMonths: 6 });
    unit.agenda.mockResolvedValue(agenda(24));

    const result = await setup.execute({ ...base, enabled: true, windowMonths: 6 });
    const [dates] = unit.setDates.mock.calls[0] as [{ nextReviewOn: string }[]];

    expect(new Set(dates.map((date) => date.nextReviewOn)).size).toBe(24);
    expect(dates.every((date) => date.nextReviewOn > '2026-12-03')).toBe(true);
    expect(result.counts).toMatchObject({ overdue: 0, total: 24 });
    expect(reviewSpies.withLock).toHaveBeenCalledTimes(1);
  });

  it('SHOULD clear every date and keep the reviews when turned off', async () => {
    unit.settings.mockResolvedValue({ enabled: true, windowMonths: 6 });
    unit.saveSettings.mockResolvedValue({ enabled: false, windowMonths: 6 });
    unit.agenda.mockResolvedValue(agenda(3, '2026-12-20'));

    const result = await setup.execute({ ...base, enabled: false, windowMonths: 6 });

    expect(unit.setDates).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ nextReviewOn: null })]),
    );
    expect(result.counts.total).toBe(0);
  });

  it('SHOULD re-spread only the future dates when the window changes', async () => {
    unit.settings.mockResolvedValue({ enabled: true, windowMonths: 6 });
    unit.saveSettings.mockResolvedValue({ enabled: true, windowMonths: 3 });
    unit.agenda.mockResolvedValue([
      agendaFixture({ assetId: 'late', nextReviewOn: '2026-11-30' }),
      agendaFixture({ assetId: 'f1', nextReviewOn: '2027-02-01' }),
      agendaFixture({ assetId: 'f2', nextReviewOn: '2027-05-01' }),
    ]);

    await setup.execute({ ...base, enabled: true, windowMonths: 3 });

    const [dates] = unit.setDates.mock.calls[0] as [{ assetId: string; nextReviewOn: string }[]];

    expect(dates.map((date) => date.assetId).sort()).toEqual(['f1', 'f2']);
    expect(dates.every((date) => date.nextReviewOn <= '2027-03-03')).toBe(true);
  });

  it('SHOULD place an asset without a date in a gap when the settings do not change', async () => {
    unit.settings.mockResolvedValue({ enabled: true, windowMonths: 6 });
    unit.saveSettings.mockResolvedValue({ enabled: true, windowMonths: 6 });
    unit.agenda.mockResolvedValue([
      agendaFixture({ assetId: 'a', nextReviewOn: '2026-12-10' }),
      agendaFixture({ assetId: 'b', nextReviewOn: null }),
    ]);

    await setup.execute({ ...base, enabled: true, windowMonths: 6 });

    expect(unit.setDates).toHaveBeenCalledWith([expect.objectContaining({ assetId: 'b' })]);
  });

  it('SHOULD refuse an archived family, an unreadable owner AND a window out of 1-24', async () => {
    await expect(
      setup.execute({ ...base, enabled: true, ownerId: 'fam-archived', windowMonths: 6 }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      setup.execute({ ...base, enabled: true, ownerId: 'other', windowMonths: 6 }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(setup.execute({ ...base, enabled: true, windowMonths: 25 })).rejects.toThrow();
    await expect(setup.execute({ ...base, enabled: true, windowMonths: 0 })).rejects.toThrow();
  });
});
