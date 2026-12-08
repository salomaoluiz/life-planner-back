import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { BookingPaymentsService } from '@api/travel/v1/booking-payments.service';
import { ItineraryService } from '@api/travel/v1/itinerary.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { CountBookingAttachmentsUseCase } from '@travel/application/use-case/CountBookingAttachmentsUseCase';
import { CreateItineraryItemUseCase } from '@travel/application/use-case/CreateItineraryItemUseCase';
import { DeleteItineraryItemUseCase } from '@travel/application/use-case/DeleteItineraryItemUseCase';
import { GetTripItineraryUseCase } from '@travel/application/use-case/GetTripItineraryUseCase';
import { ReorderItineraryDayUseCase } from '@travel/application/use-case/ReorderItineraryDayUseCase';
import { SetItineraryDayUseCase } from '@travel/application/use-case/SetItineraryDayUseCase';
import { UpdateItineraryItemUseCase } from '@travel/application/use-case/UpdateItineraryItemUseCase';
import { dayFixture, itemFixture } from '@travel/domain/entity/mocks/itinerary.fixture';
import { categoryFixture, placeFixture } from '@travel/domain/entity/mocks/place.fixture';
import { TripItineraryItemKind } from '@travel/domain/enum';

const spies = {
  compute: jest.fn(),
  counts: jest.fn().mockResolvedValue({}),
  create: jest.fn(),
  delete: jest.fn(),
  families: jest.fn(),
  get: jest.fn(),
  reorder: jest.fn(),
  setDay: jest.fn(),
  update: jest.fn(),
};
const owners = [
  { owner: 'USER', ownerId: 'user-1' },
  { archived: true, owner: 'FAMILY', ownerId: 'fam-1' },
];
const timed = itemFixture({
  endTime: '12:00',
  id: 'i-1',
  kind: TripItineraryItemKind.PLACE,
  notes: 'tickets',
  placeId: 'place-1',
  startTime: '11:00',
  title: null,
});

let setup: ItineraryService;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: true, familyId: 'fam-1' }]);
  spies.compute.mockResolvedValue({ money: new Map(), payments: new Map() });

  const module = await Test.createTestingModule({
    providers: [
      ItineraryService,
      { provide: GetUserFamilyAccessUseCase, useValue: { execute: spies.families } },
      {
        provide: BookingPaymentsService,
        useValue: { compute: spies.compute, leftToPayOf: jest.fn() },
      },
      { provide: CountBookingAttachmentsUseCase, useValue: { execute: spies.counts } },
      { provide: GetTripItineraryUseCase, useValue: { execute: spies.get } },
      { provide: CreateItineraryItemUseCase, useValue: { execute: spies.create } },
      { provide: UpdateItineraryItemUseCase, useValue: { execute: spies.update } },
      { provide: DeleteItineraryItemUseCase, useValue: { execute: spies.delete } },
      { provide: ReorderItineraryDayUseCase, useValue: { execute: spies.reorder } },
      { provide: SetItineraryDayUseCase, useValue: { execute: spies.setDay } },
    ],
  }).compile();

  setup = module.get(ItineraryService);
});

describe('ItineraryService', () => {
  const base = {
    bookings: [],
    canWrite: true,
    categories: [categoryFixture()],
    counts: { days: 2, items: 1, outside: 0, planned: 1, toSchedule: 0 },
    dayCounts: {},
    days: [
      {
        date: '2027-04-14',
        destinationId: 'dest-1',
        items: [timed, itemFixture({ id: 'i-2' })],
        number: 1,
        title: 'Arrival',
      },
      { date: '2027-04-15', destinationId: null, items: [], number: 2, title: null },
    ],
    nextBooking: null,
    outside: [{ date: '2027-05-01', items: [itemFixture({ id: 'i-3' })] }],
    places: [
      placeFixture({
        categoryId: 'cat-1',
        visit: { rating: null, recommend: null, visitedOn: '2027-04-14' },
      }),
    ],
    preview: [],
    summary: false,
    tomorrowFirst: null,
    toSchedule: ['place-2'],
    trip: { id: 'trip-1' },
  };

  it('SHOULD read the whole itinerary with omitted optional fields AND the lookups', async () => {
    spies.get.mockResolvedValue(base);

    const result = await setup.getItinerary('user-1', 'trip-1', false, '2027-04-12');

    expect(result).toEqual({
      canWrite: true,
      counts: base.counts,
      days: [
        {
          date: '2027-04-14',
          destinationId: 'dest-1',
          items: [
            {
              endTime: '12:00',
              id: 'i-1',
              kind: 'PLACE',
              notes: 'tickets',
              placeId: 'place-1',
              startTime: '11:00',
            },
            { id: 'i-2', kind: 'NOTE', title: 'Check-in' },
          ],
          number: 1,
          title: 'Arrival',
        },
        { date: '2027-04-15', items: [], number: 2 },
      ],
      lookups: {
        bookings: [],
        categories: [{ color: '#E8590C', icon: 'food', id: 'cat-1', name: 'Food' }],
        places: [
          {
            categoryId: 'cat-1',
            id: 'place-1',
            name: 'Livraria Lello',
            priority: 'WANT',
            visit: { visitedOn: '2027-04-14' },
          },
        ],
      },
      outside: [{ date: '2027-05-01', items: [{ id: 'i-3', kind: 'NOTE', title: 'Check-in' }] }],
      toSchedule: ['place-2'],
    });
    expect(spies.get.mock.calls[0][0]).toMatchObject({
      accessibleOwners: owners,
      summary: false,
      today: '2027-04-12',
    });
  });

  it('SHOULD read the summary with the preview, the tomorrow line AND the day counts', async () => {
    spies.get.mockResolvedValue({
      ...base,
      dayCounts: { '2027-04-14': 2 },
      days: [],
      preview: [base.days[0]],
      summary: true,
      tomorrowFirst: { name: 'Train', startTime: '09:00' },
    });

    const result = await setup.getItinerary('user-1', 'trip-1', true);

    expect(result).toMatchObject({
      dayCounts: { '2027-04-14': 2 },
      preview: [expect.objectContaining({ number: 1 })],
      tomorrowFirst: { name: 'Train', startTime: '09:00' },
    });
    expect(result.days).toBeUndefined();

    spies.get.mockResolvedValue({
      ...base,
      preview: [],
      summary: true,
      tomorrowFirst: { name: 'Train', startTime: null },
    });

    expect((await setup.getItinerary('user-1', 'trip-1', true)).tomorrowFirst).toEqual({
      name: 'Train',
    });
  });

  it('SHOULD create, update AND delete an item', async () => {
    spies.create.mockResolvedValue({ day: { date: '2027-04-14', items: ['i-1'] }, item: timed });
    spies.update.mockResolvedValue({ days: [{ date: '2027-04-14', items: ['i-1'] }], item: timed });

    await expect(setup.createItem('user-1', 'trip-1', { kind: 'NOTE' })).resolves.toMatchObject({
      day: { date: '2027-04-14', items: ['i-1'] },
    });
    await expect(setup.updateItem('user-1', 'i-1', { day: '2027-04-15' })).resolves.toMatchObject({
      days: [{ date: '2027-04-14', items: ['i-1'] }],
    });
    await setup.deleteItem('user-1', 'i-1');

    expect(spies.create.mock.calls[0][0]).toMatchObject({ tripId: 'trip-1', userId: 'user-1' });
    expect(spies.update.mock.calls[0][0]).toMatchObject({ id: 'i-1' });
    expect(spies.delete).toHaveBeenCalledWith({ accessibleOwners: owners, id: 'i-1' });
  });

  it('SHOULD refuse to change the kind of an item', async () => {
    await expect(setup.updateItem('user-1', 'i-1', { kind: 'PLACE' })).rejects.toThrow(
      BadRequestException,
    );
    expect(spies.update).not.toHaveBeenCalled();
  });

  it('SHOULD reorder a day AND set it, answering an empty object when it was cleared', async () => {
    spies.reorder.mockResolvedValue({ date: '2027-04-14', items: ['i-2', 'i-1'] });
    spies.setDay.mockResolvedValueOnce(dayFixture({ destinationId: 'dest-1', title: 'Arrival' }));
    spies.setDay.mockResolvedValueOnce(null);

    await expect(
      setup.reorderDay('user-1', 'trip-1', '2027-04-14', { itemIds: ['i-2', 'i-1'] }),
    ).resolves.toEqual({ date: '2027-04-14', items: ['i-2', 'i-1'] });
    await expect(
      setup.setDay('user-1', 'trip-1', '2027-04-14', { destinationId: 'dest-1', title: 'Arrival' }),
    ).resolves.toEqual({
      day: { date: '2027-04-14', destinationId: 'dest-1', id: 'day-1', title: 'Arrival' },
    });
    await expect(setup.setDay('user-1', 'trip-1', '2027-04-14', {})).resolves.toEqual({});
    expect(spies.setDay).toHaveBeenLastCalledWith({
      accessibleOwners: owners,
      date: '2027-04-14',
      destinationId: null,
      title: null,
      tripId: 'trip-1',
    });
  });
});
