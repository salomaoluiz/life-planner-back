import { Test } from '@nestjs/testing';

import { TripLinkService } from '@api/finance/v1/trip-link.service';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';

const assertSpy = jest.fn();
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
let setup: TripLinkService;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      TripLinkService,
      { provide: AssertTripLinkableUseCase, useValue: { execute: assertSpy } },
    ],
  }).compile();

  setup = module.get(TripLinkService);
});

describe('TripLinkService (spec 144 rule 8)', () => {
  it('SHOULD add nothing WHEN no trip is named', async () => {
    await expect(setup.resolve(owners, undefined)).resolves.toEqual({});
    expect(assertSpy).not.toHaveBeenCalled();
  });

  it('SHOULD resolve the trip the caller may write AND hand its owner on', async () => {
    assertSpy.mockResolvedValue({
      id: 'trip-1',
      name: 'x',
      owner: OwnerType.FAMILY,
      ownerId: 'fam-1',
    });

    await expect(setup.resolve(owners, 'trip-1')).resolves.toEqual({
      trip: { currency: null, id: 'trip-1', owner: OwnerType.FAMILY, ownerId: 'fam-1' },
    });
    expect(assertSpy).toHaveBeenCalledWith({ accessibleOwners: owners, id: 'trip-1', write: true });
  });

  it('SHOULD let the refusal of travel through', async () => {
    assertSpy.mockRejectedValue(new Error('TRIP_NOT_FOUND'));

    await expect(setup.resolve(owners, 'trip-9')).rejects.toThrow('TRIP_NOT_FOUND');
  });
});
