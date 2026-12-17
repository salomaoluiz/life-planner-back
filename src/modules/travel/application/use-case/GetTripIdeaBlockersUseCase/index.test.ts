import { setup, spies } from './index.mocks';

describe('GetTripIdeaBlockersUseCase', () => {
  it('SHOULD merge the finance rows with the travel counts, in stable order AND with the total (spec 164 FR 18)', async () => {
    spies.countIdeaBlockers.mockResolvedValue({ BUDGET: 1, ITINERARY: 2, SPLIT: 3 });

    await expect(setup.execute({ expenses: 3, tripId: 'trip-1' })).resolves.toEqual({
      blockers: [
        { count: 3, kind: 'EXPENSES' },
        { count: 2, kind: 'ITINERARY' },
        { count: 1, kind: 'BUDGET' },
        { count: 3, kind: 'SPLIT' },
      ],
      total: 9,
    });
    expect(spies.countIdeaBlockers).toHaveBeenCalledWith('trip-1');
  });

  it('SHOULD return nothing WHEN there are no rows AND validate the input', async () => {
    spies.countIdeaBlockers.mockResolvedValue({});

    await expect(setup.execute({ expenses: 0, tripId: 'trip-1' })).resolves.toEqual({
      blockers: [],
      total: 0,
    });
    await expect(setup.execute({ expenses: -1, tripId: 'trip-1' })).rejects.toMatchObject({
      status: 400,
    });
  });
});
