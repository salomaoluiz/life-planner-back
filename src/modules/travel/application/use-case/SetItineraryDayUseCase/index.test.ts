import { dayFixture, itinerarySpies, owners, setup, tripFixture } from './index.mocks';

const base = {
  accessibleOwners: owners,
  date: '2027-04-14',
  destinationId: null,
  title: 'Arrival',
  tripId: 'trip-1',
};

describe('SetItineraryDayUseCase', () => {
  it('SHOULD store the title', async () => {
    await expect(setup.execute(base)).resolves.toEqual(dayFixture({ title: 'Arrival' }));
    expect(itinerarySpies.upsertDay).toHaveBeenCalledWith('trip-1', '2027-04-14', {
      destinationId: null,
      title: 'Arrival',
    });
  });

  it('SHOULD accept a destination of the trip AND refuse another one', async () => {
    const destinationId = tripFixture().destinations[0].id;

    await expect(setup.execute({ ...base, destinationId })).resolves.toBeDefined();
    await expect(setup.execute({ ...base, destinationId: 'nope' })).rejects.toMatchObject({
      response: { code: 'ITINERARY_DESTINATION_INVALID' },
    });
  });

  it('SHOULD delete the settings when both are empty', async () => {
    await expect(setup.execute({ ...base, title: null })).resolves.toBeNull();
    expect(itinerarySpies.deleteDay).toHaveBeenCalledWith('trip-1', '2027-04-14');
  });

  it('SHOULD refuse a day out of the trip dates', async () => {
    await expect(setup.execute({ ...base, date: '2027-06-01' })).rejects.toMatchObject({
      response: { code: 'ITINERARY_DAY_OUT_OF_RANGE' },
    });
  });
});
