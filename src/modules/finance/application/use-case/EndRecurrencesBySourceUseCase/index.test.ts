import { mocks, setup } from './index.mocks';

const base = { accessibleOwners: mocks.accessibleOwners, accountId: 'account-1' };

describe('EndRecurrencesBySourceUseCase', () => {
  it('SHOULD end each active series at its last real occurrence AND return how many', async () => {
    expect(await setup.execute(base)).toBe(1);

    expect(mocks.recurrenceRepository.findByOwners).toHaveBeenCalledWith(mocks.accessibleOwners, {
      accountId: 'account-1',
      creditCardId: undefined,
      status: 'ACTIVE',
      transfers: 'ALL',
    });
    expect(mocks.recurrenceRepository.applyChange).toHaveBeenCalledWith({
      fromNumber: 4,
      rowPatch: {},
      seriesPatch: { endDate: '2026-12-05', nextOccurrenceDate: null, status: 'ENDED' },
      sourceId: 'series-1',
    });
  });

  it('SHOULD keep the end date empty WHEN nothing was generated yet', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([
      { ...mocks.series, lastGeneratedNumber: 0 },
    ]);

    await setup.execute({ ...base, accountId: undefined, creditCardId: 'card-1' });

    expect(mocks.recurrenceRepository.applyChange.mock.calls[0][0].seriesPatch).toEqual({
      endDate: undefined,
      nextOccurrenceDate: null,
      status: 'ENDED',
    });
  });

  it('SHOULD do nothing WHEN the source has no active series', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([]);

    expect(await setup.execute(base)).toBe(0);
    expect(mocks.recurrenceRepository.applyChange).not.toHaveBeenCalled();
  });

  it('SHOULD require exactly one source', async () => {
    await expect(setup.execute({ accessibleOwners: mocks.accessibleOwners })).rejects.toThrow();
    await expect(setup.execute({ ...base, creditCardId: 'card-1' })).rejects.toThrow();
  });
});

it('SHOULD invalidate the gate of the ended series owners (spec 081)', async () => {
  await setup.execute(base);

  expect(mocks.gate.invalidate).toHaveBeenCalledWith([mocks.series.ownerId]);
});

it('SHOULD not invalidate WHEN no series was ended (spec 081)', async () => {
  mocks.recurrenceRepository.findByOwners.mockResolvedValue([]);

  await setup.execute(base);

  expect(mocks.gate.invalidate).not.toHaveBeenCalled();
});

it('SHOULD end a series a routine task drives through the managed end, with the reason SOURCE_ARCHIVED (spec 188)', async () => {
  mocks.recurrenceRepository.findByOwners.mockResolvedValue([
    { ...mocks.series, routineId: 'routine-1', routineManaged: true, routineTaskId: 'task-1' },
    { ...mocks.series, id: 'series-2' },
  ]);

  expect(await setup.execute(base)).toBe(2);
  expect(mocks.recurrenceRepository.endManaged).toHaveBeenCalledWith({
    reason: 'SOURCE_ARCHIVED',
    release: false,
    routineIds: [],
    taskIds: ['task-1'],
  });
  expect(mocks.recurrenceRepository.applyChange).toHaveBeenCalledTimes(1);
  expect(mocks.recurrenceRepository.applyChange.mock.calls[0][0].sourceId).toBe('series-2');
});
