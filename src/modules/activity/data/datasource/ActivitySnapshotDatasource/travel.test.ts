import { ActivityEntityType, ActivityModule } from '@activity/domain/enum';
import { Database } from '@shared/infra/db/Database';

import { ActivitySnapshotDatasource } from './index';

function reader(trip: unknown, budget: unknown = null, plan: unknown = null) {
  const client = {
    family: { findUnique: jest.fn().mockResolvedValue({ name: 'Family' }) },
    trip: { findUnique: jest.fn().mockResolvedValue(trip) },
    tripBudget: { findUnique: jest.fn().mockResolvedValue(budget) },
    tripCurrencyPlan: { findUnique: jest.fn().mockResolvedValue(plan) },
    user: { findUnique: jest.fn().mockResolvedValue({ name: 'Ana' }) },
  };

  return new ActivitySnapshotDatasource({ client } as unknown as Database);
}

describe('travel snapshots', () => {
  it('SHOULD describe a trip with its destinations AND the names of its travelers', async () => {
    const snapshot = await reader({
      currency: 'EUR',
      destinations: [{ country_code: 'PT', name: 'Lisbon' }],
      end_date: new Date('2027-04-26T00:00:00.000Z'),
      id: 't-1',
      name: 'Portugal',
      owner: 'FAMILY',
      owner_id: 'f-1',
      start_date: new Date('2027-04-12T00:00:00.000Z'),
      status: 'PLANNING',
      travelers: [
        { kind: 'MEMBER', name: null, user: { name: 'Test User' } },
        { kind: 'GUEST', name: 'Guest One', user: null },
      ],
      wallets: [
        { account: { name: 'Dollars' }, opening_rate: { toString: () => '5.4' } },
        { account: { name: 'Global card' }, opening_rate: null },
      ],
    }).read(ActivityEntityType.TRIP, 't-1');

    expect(snapshot).toMatchObject({
      bookingDate: '2027-04-12',
      entityId: 't-1',
      fields: {
        currency: 'EUR',
        destinations: ['Lisbon (PT)'],
        status: 'PLANNING',
        travelers: ['Test User', 'Guest One'],
        wallets: ['Dollars · opening 5.4', 'Global card'],
      },
      label: 'Portugal',
      modules: [ActivityModule.TRAVEL],
      owners: [{ ownerId: 'f-1', ownerName: 'Family', ownerType: 'FAMILY' }],
    });
  });

  it('SHOULD describe an idea with its idea fields, note AND no booking date (spec 164)', async () => {
    const snapshot = await reader({
      currency: null,
      destinations: [{ country_code: 'JP', name: 'Tokyo' }],
      duration_days: 15,
      end_date: null,
      estimate_amount: BigInt(3800000),
      estimate_mode: 'TOTAL',
      id: 't-2',
      name: 'Japan in spring',
      notes: 'Cherry blossom',
      owner: 'USER',
      owner_id: 'u-1',
      start_date: null,
      status: 'IDEA',
      travelers: [{ kind: 'MEMBER', name: null, user: { name: 'Ana' } }],
      wallets: [],
      when_month: 4,
      when_year: 2028,
    }).read(ActivityEntityType.TRIP, 't-2');

    expect(snapshot).toMatchObject({
      entityId: 't-2',
      fields: {
        durationDays: 15,
        endDate: undefined,
        estimate: { amount: 3800000, mode: 'TOTAL' },
        notes: 'Cherry blossom',
        startDate: undefined,
        status: 'IDEA',
        whenMonth: 4,
        whenYear: 2028,
      },
      label: 'Japan in spring',
    });
    expect(snapshot?.bookingDate).toBeUndefined();
  });

  it('SHOULD answer null for a missing trip', async () => {
    await expect(reader(null).read(ActivityEntityType.TRIP, 't-1')).resolves.toBeNull();
  });

  it('SHOULD describe a trip budget with its lines AND the Others amount, or answer null', async () => {
    const snapshot = await reader(null, {
      lines: [
        { amount: BigInt(800000), category: { name: 'Lodging' }, in_daily: false },
        { amount: BigInt(300000), category: { name: 'Food' }, in_daily: true },
      ],
      other_amount: BigInt(150000),
      other_in_daily: true,
      trip: {
        name: 'Portugal',
        owner: 'FAMILY',
        owner_id: 'f-1',
        start_date: new Date('2027-04-12T00:00:00.000Z'),
      },
      trip_id: 't-1',
    }).read(ActivityEntityType.TRIP_BUDGET, 't-1');

    expect(snapshot).toMatchObject({
      entityId: 't-1',
      fields: {
        lines: ['Lodging: 800000 · outside daily', 'Food: 300000'],
        otherAmount: 150000,
        otherInDaily: true,
      },
      label: 'Portugal',
      modules: [ActivityModule.TRAVEL],
    });
    await expect(reader(null).read(ActivityEntityType.TRIP_BUDGET, 't-1')).resolves.toBeNull();
  });
});

describe('trip currency plan snapshot (spec 162)', () => {
  it('SHOULD describe the plan with its currency, amount AND alert rate, or answer null', async () => {
    const snapshot = await reader(null, null, {
      alert_rate: { toString: () => '5.5' },
      currency: 'USD',
      target_amount: 150000,
      trip: {
        name: 'New York',
        owner: 'USER',
        owner_id: 'u-1',
        start_date: new Date('2027-05-10T00:00:00.000Z'),
      },
      trip_id: 't-1',
    }).read(ActivityEntityType.TRIP_CURRENCY_PLAN, 't-1');

    expect(snapshot).toMatchObject({
      bookingDate: '2027-05-10',
      entityId: 't-1',
      fields: { alertRate: '5.5', currency: 'USD', targetAmount: 150000 },
      label: 'New York',
    });
    await expect(
      reader(null).read(ActivityEntityType.TRIP_CURRENCY_PLAN, 't-1'),
    ).resolves.toBeNull();
  });
});

describe('trip place snapshots (spec 149)', () => {
  function placeReader(place: unknown, category: unknown = null) {
    const client = {
      family: { findUnique: jest.fn().mockResolvedValue({ name: 'Family' }) },
      tripPlace: { findUnique: jest.fn().mockResolvedValue(place) },
      tripPlaceCategory: { findUnique: jest.fn().mockResolvedValue(category) },
      user: { findUnique: jest.fn().mockResolvedValue({ name: 'Ana' }) },
    };

    return new ActivitySnapshotDatasource({ client } as unknown as Database);
  }

  it('SHOULD describe a place with its trip, category, destination, cost and visit', async () => {
    const snapshot = await placeReader({
      category: { name: 'Food' },
      cost_amount: BigInt(1500),
      cost_currency: 'EUR',
      destination: { name: 'Porto' },
      id: 'p-1',
      name: 'Lello',
      priority: 'MUST',
      rating: 5,
      recommend: true,
      trip: {
        name: 'Portugal',
        owner: 'USER',
        owner_id: 'u-1',
        start_date: new Date('2027-04-12T00:00:00.000Z'),
      },
      visited_on: new Date('2027-04-20T00:00:00.000Z'),
    }).read(ActivityEntityType.TRIP_PLACE, 'p-1');

    expect(snapshot).toMatchObject({
      entityId: 'p-1',
      fields: {
        category: 'Food',
        cost: '1500 EUR',
        destination: 'Porto',
        priority: 'MUST',
        trip: 'Portugal',
        visitedOn: '2027-04-20',
      },
      label: 'Lello',
      modules: [ActivityModule.TRAVEL],
    });
  });

  it('SHOULD describe a place without optional data, or answer null', async () => {
    const snapshot = await placeReader({
      category: null,
      cost_amount: null,
      destination: null,
      id: 'p-1',
      name: 'Lello',
      priority: 'WANT',
      rating: null,
      recommend: null,
      trip: {
        name: 'Portugal',
        owner: 'USER',
        owner_id: 'u-1',
        start_date: new Date('2027-04-12T00:00:00.000Z'),
      },
      visited_on: null,
    }).read(ActivityEntityType.TRIP_PLACE, 'p-1');

    expect(snapshot?.fields).toMatchObject({ category: null, cost: null, visitedOn: null });
    await expect(placeReader(null).read(ActivityEntityType.TRIP_PLACE, 'p-1')).resolves.toBeNull();
  });

  it('SHOULD describe a place category, or answer null', async () => {
    const snapshot = await placeReader(null, {
      archived_at: null,
      color: '#E8590C',
      created_at: new Date('2026-12-09T10:00:00.000Z'),
      icon: 'food',
      id: 'c-1',
      name: 'Food',
      owner: 'FAMILY',
      owner_id: 'f-1',
    }).read(ActivityEntityType.TRIP_PLACE_CATEGORY, 'c-1');

    expect(snapshot).toMatchObject({
      fields: { archived: false, color: '#E8590C', icon: 'food', name: 'Food' },
      owners: [{ ownerId: 'f-1', ownerType: 'FAMILY' }],
    });
    await expect(
      placeReader(null).read(ActivityEntityType.TRIP_PLACE_CATEGORY, 'c-1'),
    ).resolves.toBeNull();
  });

  describe('itinerary', () => {
    function reader(item: unknown, dayRow: unknown) {
      const client = {
        family: { findUnique: jest.fn().mockResolvedValue({ name: 'Family' }) },
        tripItineraryDay: { findUnique: jest.fn().mockResolvedValue(dayRow) },
        tripItineraryItem: { findUnique: jest.fn().mockResolvedValue(item) },
        user: { findUnique: jest.fn().mockResolvedValue({ name: 'Ana' }) },
      };

      return new ActivitySnapshotDatasource({ client } as unknown as Database);
    }
    const trip = {
      name: 'Portugal',
      owner: 'USER',
      owner_id: 'u-1',
      start_date: new Date('2027-04-12'),
    };

    it('SHOULD describe an item by its place or title, with day and times', async () => {
      const snapshot = await reader(
        {
          day: new Date('2027-04-15T00:00:00.000Z'),
          end_time: new Date('1970-01-01T12:00:00.000Z'),
          id: 'i-1',
          kind: 'PLACE',
          place: { name: 'Lello' },
          start_time: new Date('1970-01-01T11:00:00.000Z'),
          title: null,
          trip,
        },
        null,
      ).read(ActivityEntityType.TRIP_ITINERARY_ITEM, 'i-1');

      expect(snapshot).toMatchObject({
        fields: {
          day: '2027-04-15',
          endTime: '12:00',
          kind: 'PLACE',
          startTime: '11:00',
          trip: 'Portugal',
        },
        label: 'Lello',
        modules: [ActivityModule.TRAVEL],
      });
    });

    it('SHOULD describe a day with city and title, or answer null', async () => {
      const snapshot = await reader(null, {
        date: new Date('2027-04-15T00:00:00.000Z'),
        destination: { name: 'Porto' },
        id: 'd-1',
        title: 'Chegada',
        trip,
      }).read(ActivityEntityType.TRIP_ITINERARY_DAY, 'd-1');

      expect(snapshot).toMatchObject({
        fields: { city: 'Porto', date: '2027-04-15', title: 'Chegada', trip: 'Portugal' },
        label: 'Chegada',
      });
      await expect(
        reader(null, null).read(ActivityEntityType.TRIP_ITINERARY_ITEM, 'x'),
      ).resolves.toBeNull();
    });
  });

  it('SHOULD describe a booking attachment without the file, its key or its URL (spec 152)', async () => {
    const client = {
      family: { findUnique: jest.fn() },
      tripBookingAttachment: {
        findUnique: jest.fn().mockResolvedValue({
          booking: { start_date: new Date('2027-04-13T00:00:00.000Z'), title: 'Hotel' },
          extension: 'pdf',
          id: 'a-1',
          name: 'Voucher',
          size_bytes: 1200,
          storage_key: 'travel/bookings/2027/04/a-1',
          trip: { owner: 'USER', owner_id: 'u-1' },
        }),
      },
      user: { findUnique: jest.fn().mockResolvedValue({ name: 'Ana' }) },
    };
    const snapshot = await new ActivitySnapshotDatasource({ client } as unknown as Database).read(
      ActivityEntityType.TRIP_BOOKING_ATTACHMENT,
      'a-1',
    );

    expect(snapshot).toMatchObject({
      fields: { bookingTitle: 'Hotel', extension: 'pdf', name: 'Voucher', sizeBytes: 1200 },
      label: 'Voucher.pdf',
    });
    expect(JSON.stringify(snapshot)).not.toContain('travel/bookings');
  });

  describe('checklist', () => {
    function checklistReader(item: unknown, template: unknown) {
      const client = {
        family: { findUnique: jest.fn().mockResolvedValue({ name: 'Family' }) },
        tripChecklistItem: { findUnique: jest.fn().mockResolvedValue(item) },
        tripChecklistTemplate: { findUnique: jest.fn().mockResolvedValue(template) },
        user: { findUnique: jest.fn().mockResolvedValue({ name: 'Ana' }) },
      };

      return new ActivitySnapshotDatasource({ client } as unknown as Database);
    }

    it('SHOULD describe an item with its group, deadline, responsible AND trip', async () => {
      const snapshot = await checklistReader(
        {
          days_before: 30,
          group: 'HEALTH',
          id: 'i-1',
          title: 'Insurance',
          traveler: { name: null, user: { name: 'Test User' } },
          trip: {
            name: 'Portugal',
            owner: 'USER',
            owner_id: 'u-1',
            start_date: new Date('2027-04-12T00:00:00.000Z'),
          },
        },
        null,
      ).read(ActivityEntityType.TRIP_CHECKLIST_ITEM, 'i-1');

      expect(snapshot).toMatchObject({
        fields: {
          daysBefore: 30,
          group: 'HEALTH',
          responsible: 'Test User',
          title: 'Insurance',
          trip: 'Portugal',
        },
        label: 'Insurance',
      });
    });
    it('SHOULD describe an item with a guest, no responsible AND a missing item', async () => {
      const row = {
        days_before: null,
        group: 'OTHER',
        id: 'i-1',
        title: 'Keys',
        trip: { name: 'T', owner: 'USER', owner_id: 'u-1', start_date: new Date('2027-04-12') },
      };

      await expect(
        checklistReader({ ...row, traveler: { name: 'Guest', user: null } }, null).read(
          ActivityEntityType.TRIP_CHECKLIST_ITEM,
          'i-1',
        ),
      ).resolves.toMatchObject({ fields: { responsible: 'Guest' } });
      await expect(
        checklistReader({ ...row, traveler: null }, null).read(
          ActivityEntityType.TRIP_CHECKLIST_ITEM,
          'i-1',
        ),
      ).resolves.toMatchObject({ fields: { responsible: null } });
      await expect(
        checklistReader(null, null).read(ActivityEntityType.TRIP_CHECKLIST_ITEM, 'x'),
      ).resolves.toBeNull();
    });
    it('SHOULD describe a template with its owner AND item count', async () => {
      const snapshot = await checklistReader(null, {
        _count: { items: 4 },
        created_at: new Date('2026-12-01T00:00:00.000Z'),
        id: 'tp-1',
        name: 'Europe',
        owner: 'FAMILY',
        owner_id: 'f-1',
      }).read(ActivityEntityType.TRIP_CHECKLIST_TEMPLATE, 'tp-1');

      expect(snapshot).toMatchObject({
        fields: { itemCount: 4, name: 'Europe' },
        owners: [{ ownerId: 'f-1', ownerType: 'FAMILY' }],
      });
      await expect(
        checklistReader(null, null).read(ActivityEntityType.TRIP_CHECKLIST_TEMPLATE, 'x'),
      ).resolves.toBeNull();
    });
  });
  describe('packing', () => {
    function packingReader(item: unknown, template: unknown) {
      const client = {
        family: { findUnique: jest.fn().mockResolvedValue({ name: 'Family' }) },
        tripPackingItem: { findUnique: jest.fn().mockResolvedValue(item) },
        tripPackingTemplate: { findUnique: jest.fn().mockResolvedValue(template) },
        user: { findUnique: jest.fn().mockResolvedValue({ name: 'Ana' }) },
      };

      return new ActivitySnapshotDatasource({ client } as unknown as Database);
    }
    const row = {
      category: 'Roupas',
      id: 'p-1',
      name: 'Meias',
      quantity: 1,
      quantity_max: 7,
      quantity_mode: 'PER_DAY',
      to_buy: false,
      trip: {
        name: 'Portugal',
        owner: 'USER',
        owner_id: 'u-1',
        start_date: new Date('2027-04-12'),
      },
    };

    it('SHOULD describe an item with category, quantity text, whose AND trip', async () => {
      await expect(
        packingReader({ ...row, traveler: { name: null, user: { name: 'Test User' } } }, null).read(
          ActivityEntityType.TRIP_PACKING_ITEM,
          'p-1',
        ),
      ).resolves.toMatchObject({
        fields: {
          category: 'Roupas',
          quantity: '1/day (max 7)',
          trip: 'Portugal',
          whose: 'Test User',
        },
        label: 'Meias',
      });
    });
    it('SHOULD write the quantity of each mode, a guest, no whose AND a missing item', async () => {
      async function read(overrides: object) {
        return packingReader({ ...row, traveler: null, ...overrides }, null).read(
          ActivityEntityType.TRIP_PACKING_ITEM,
          'p-1',
        );
      }

      await expect(
        read({ quantity: 4, quantity_max: null, quantity_mode: 'FIXED' }),
      ).resolves.toMatchObject({
        fields: { quantity: '4', whose: null },
      });
      await expect(read({ quantity: 2, quantity_max: null })).resolves.toMatchObject({
        fields: { quantity: '2/day' },
      });
      await expect(read({ quantity: null, quantity_mode: 'NONE' })).resolves.toMatchObject({
        fields: { quantity: null },
      });
      await expect(
        packingReader({ ...row, traveler: { name: 'Guest', user: null } }, null).read(
          ActivityEntityType.TRIP_PACKING_ITEM,
          'p-1',
        ),
      ).resolves.toMatchObject({ fields: { whose: 'Guest' } });
      await expect(
        packingReader(null, null).read(ActivityEntityType.TRIP_PACKING_ITEM, 'x'),
      ).resolves.toBeNull();
    });
    it('SHOULD describe a packing template with its owner AND item count', async () => {
      const snapshot = await packingReader(null, {
        _count: { items: 9 },
        created_at: new Date('2026-12-01T00:00:00.000Z'),
        id: 'tp-1',
        name: 'My bag',
        owner: 'FAMILY',
        owner_id: 'f-1',
      }).read(ActivityEntityType.TRIP_PACKING_TEMPLATE, 'tp-1');

      expect(snapshot).toMatchObject({
        fields: { itemCount: 9, name: 'My bag' },
        owners: [{ ownerId: 'f-1', ownerType: 'FAMILY' }],
      });
      await expect(
        packingReader(null, null).read(ActivityEntityType.TRIP_PACKING_TEMPLATE, 'x'),
      ).resolves.toBeNull();
    });
  });
});
