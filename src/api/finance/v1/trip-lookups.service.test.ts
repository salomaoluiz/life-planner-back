import { Test } from '@nestjs/testing';

import { TripLookupsService } from '@api/finance/v1/trip-lookups.service';
import TransactionEntityFixture from '@finance/domain/entity/mocks/TransactionEntity.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { GetTripLookupsUseCase } from '@travel/application/use-case/GetTripLookupsUseCase';

const lookupsSpy = jest.fn();
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const lookups = { accounts: {}, categories: {}, creditCards: {}, tags: {} };
let setup: TripLookupsService;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      TripLookupsService,
      { provide: GetTripLookupsUseCase, useValue: { execute: lookupsSpy } },
    ],
  }).compile();

  setup = module.get(TripLookupsService);
});

describe('TripLookupsService (spec 144 rule 20)', () => {
  it('SHOULD NOT read anything WHEN no row belongs to a trip', async () => {
    const rows = [new TransactionEntityFixture().build()];

    await expect(setup.attach(owners, rows, lookups)).resolves.toBe(lookups);
    expect(lookupsSpy).not.toHaveBeenCalled();
  });

  it('SHOULD add each referenced trip once WITH its chip data', async () => {
    const rows = [
      { ...new TransactionEntityFixture().build(), tripId: 't1' },
      { ...new TransactionEntityFixture().build(), tripId: 't1' },
    ];
    lookupsSpy.mockResolvedValue([
      {
        color: '#112233',
        icon: 'airplane',
        id: 't1',
        name: 'Lisbon',
        owner: 'USER',
        ownerId: 'user-1',
      },
    ]);

    const result = await setup.attach(owners, rows, lookups);

    expect(lookupsSpy).toHaveBeenCalledTimes(1);
    expect(result.trips).toEqual({ t1: { color: '#112233', icon: 'airplane', name: 'Lisbon' } });
  });
});
