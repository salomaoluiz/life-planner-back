import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { CreateTripInput } from '@travel/application/dto/Trip';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripTravelerKind } from '@travel/domain/enum';

import { setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const input: CreateTripInput = {
  accessibleOwners: owners,
  destinations: [
    { countryCode: 'PT', name: '  Lisbon ' },
    { countryCode: 'PT', name: 'Porto' },
  ],
  endDate: '2027-04-26',
  memberUserIds: ['user-1'],
  name: ' Portugal  trip ',
  ownerId: 'user-1',
  ownerType: OwnerType.USER,
  startDate: '2027-04-12',
  today: '2027-01-01',
  travelers: [
    { kind: TripTravelerKind.MEMBER, userId: 'user-1' },
    { kind: TripTravelerKind.GUEST, name: ' Ana ' },
  ],
  userId: 'user-1',
};

beforeEach(() => {
  spies.create.mockResolvedValue(tripFixture());
});

describe('CreateTripUseCase', () => {
  it('SHOULD create the normalized trip with the default cover AND status', async () => {
    const trip = await setup.execute(input);

    expect(spies.create).toHaveBeenCalledWith(
      {
        color: '#4F5BD5',
        currency: null,
        destinations: [
          { countryCode: 'PT', name: 'Lisbon' },
          { countryCode: 'PT', name: 'Porto' },
        ],
        durationDays: null,
        endDate: '2027-04-26',
        estimateAmount: null,
        estimateMode: null,
        icon: 'airplane',
        name: 'Portugal trip',
        notes: null,
        owner: 'USER',
        ownerId: 'user-1',
        startDate: '2027-04-12',
        status: 'PLANNING',
        travelers: [
          { id: undefined, kind: 'MEMBER', userId: 'user-1' },
          { id: undefined, kind: 'GUEST', name: 'Ana' },
        ],
        whenMonth: null,
        whenYear: null,
      },
      'user-1',
    );
    expect(trip.readOnly).toBe(false);
  });

  it('SHOULD keep a cover, a currency AND a past status the client sends', async () => {
    await setup.execute({
      ...input,
      color: '#112233',
      currency: 'EUR',
      icon: 'bag-suitcase',
      iconCatalog: ['bag-suitcase'],
      status: 'DONE' as never,
    });

    expect(spies.create).toHaveBeenCalledWith(
      expect.objectContaining({
        color: '#112233',
        currency: 'EUR',
        icon: 'bag-suitcase',
        status: 'DONE',
      }),
      'user-1',
    );
  });

  it('SHOULD answer 403 for an owner the caller does not belong to AND 422 for an archived family', async () => {
    await expect(setup.execute({ ...input, ownerId: 'other' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      setup.execute({ ...input, ownerId: 'fam-old', ownerType: OwnerType.FAMILY }),
    ).rejects.toMatchObject({ status: 422 });
    expect(spies.create).not.toHaveBeenCalled();
  });

  it('SHOULD create an idea without dates with its when, duration, estimate AND note (spec 164)', async () => {
    await setup.execute({
      ...input,
      durationDays: 15,
      endDate: undefined,
      estimate: { amount: 900_000, mode: 'PER_PERSON' },
      notes: '  Cherry blossom  ',
      startDate: undefined,
      status: 'IDEA',
      whenMonth: 4,
      whenYear: 2028,
    } as never);

    expect(spies.create).toHaveBeenCalledWith(
      expect.objectContaining({
        durationDays: 15,
        endDate: null,
        estimateAmount: 900_000,
        estimateMode: 'PER_PERSON',
        notes: 'Cherry blossom',
        startDate: null,
        status: 'IDEA',
        whenMonth: 4,
        whenYear: 2028,
      }),
      'user-1',
    );
  });

  it.each([
    ['TRIP_DATES_INVALID', { endDate: '2027-04-01' }],
    ['TRIP_TOO_LONG', { endDate: '2028-06-01' }],
    ['TRIP_IDEA_DATES_NOT_ALLOWED', { status: 'IDEA' }],
    ['TRIP_STATUS_NOT_ALLOWED', { status: 'CANCELLED' }],
    ['TRIP_DATES_REQUIRED', { endDate: undefined, startDate: undefined }],
    ['TRIP_DATES_REQUIRED', { startDate: undefined }],
    ['TRIP_IDEA_FIELDS_NOT_ALLOWED', { whenYear: 2028 }],
    [
      'TRIP_IDEA_WHEN_INVALID',
      { endDate: undefined, startDate: undefined, status: 'IDEA', whenMonth: 4 },
    ],
    [
      'TRIP_IDEA_WHEN_INVALID',
      { endDate: undefined, startDate: undefined, status: 'IDEA', whenYear: 1999 },
    ],
    [
      'TRIP_IDEA_WHEN_INVALID',
      { endDate: undefined, startDate: undefined, status: 'IDEA', whenMonth: 13, whenYear: 2028 },
    ],
    [
      'TRIP_IDEA_DURATION_INVALID',
      { durationDays: 400, endDate: undefined, startDate: undefined, status: 'IDEA' },
    ],
    [
      'TRIP_ESTIMATE_INVALID',
      {
        endDate: undefined,
        estimate: { amount: 0, mode: 'TOTAL' },
        startDate: undefined,
        status: 'IDEA',
      },
    ],
    [
      'TRIP_ESTIMATE_INVALID',
      {
        endDate: undefined,
        estimate: { amount: 10_000_000_001, mode: 'TOTAL' },
        startDate: undefined,
        status: 'IDEA',
      },
    ],
    [
      'TRIP_ESTIMATE_INVALID',
      {
        endDate: undefined,
        estimate: { amount: 100, mode: 'OTHER' },
        startDate: undefined,
        status: 'IDEA',
      },
    ],
    [
      'TRIP_NOTES_TOO_LONG',
      { endDate: undefined, notes: 'x'.repeat(1001), startDate: undefined, status: 'IDEA' },
    ],
    ['CURRENCY_NOT_SUPPORTED', { currency: 'BRL' }],
    ['CURRENCY_NOT_SUPPORTED', { currency: 'XXX' }],
    ['COUNTRY_INVALID', { destinations: [{ countryCode: 'ZZ', name: 'Nowhere' }] }],
    ['ICON_NOT_FOUND', { icon: 'nope', iconCatalog: ['airplane'] }],
    ['TRAVELERS_REQUIRED', { travelers: [] }],
    ['TRAVELER_NOT_MEMBER', { travelers: [{ kind: 'MEMBER', userId: 'user-2' }] }],
    [
      'TRAVELER_DUPLICATED',
      {
        travelers: [
          { kind: 'GUEST', name: 'João' },
          { kind: 'GUEST', name: 'joao' },
        ],
      },
    ],
  ])('SHOULD answer 422 %s', async (code, patch) => {
    await expect(setup.execute({ ...input, ...(patch as object) } as never)).rejects.toMatchObject({
      response: { code },
      status: 422,
    });
  });

  it('SHOULD answer 400 for a missing name or destination', async () => {
    await expect(setup.execute({ ...input, name: ' ' })).rejects.toMatchObject({ status: 400 });
    await expect(setup.execute({ ...input, destinations: [] })).rejects.toMatchObject({
      status: 400,
    });
  });
});
