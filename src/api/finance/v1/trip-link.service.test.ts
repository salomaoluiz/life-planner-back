import { Test } from '@nestjs/testing';

import { TripLinkService } from '@api/finance/v1/trip-link.service';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ApplyDefaultTripShareUseCase } from '@travel/application/use-case/ApplyDefaultTripShareUseCase';
import { AssertBookingLinkableUseCase } from '@travel/application/use-case/AssertBookingLinkableUseCase';
import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';

const assertSpy = jest.fn();
const bookingSpy = jest.fn();
const defaultShareSpy = jest.fn();
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
let setup: TripLinkService;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      TripLinkService,
      { provide: AssertTripLinkableUseCase, useValue: { execute: assertSpy } },
      { provide: AssertBookingLinkableUseCase, useValue: { execute: bookingSpy } },
      { provide: ApplyDefaultTripShareUseCase, useValue: { execute: defaultShareSpy } },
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

  it('SHOULD check the booking AND hand its id on (spec 151 rule 15)', async () => {
    assertSpy.mockResolvedValue({ id: 'trip-1', owner: OwnerType.USER, ownerId: 'user-1' });
    bookingSpy.mockResolvedValue({ id: 'book-1' });

    await expect(setup.resolve(owners, 'trip-1', 'book-1')).resolves.toEqual({
      trip: {
        bookingId: 'book-1',
        currency: null,
        id: 'trip-1',
        owner: OwnerType.USER,
        ownerId: 'user-1',
      },
    });
    expect(bookingSpy).toHaveBeenCalledWith({
      accessibleOwners: owners,
      id: 'book-1',
      tripId: 'trip-1',
    });
    await expect(setup.resolve(owners, undefined, 'book-1')).rejects.toThrow(
      'A booking needs the trip it belongs to',
    );
  });

  it('SHOULD let the refusal of travel through', async () => {
    assertSpy.mockRejectedValue(new Error('TRIP_NOT_FOUND'));

    await expect(setup.resolve(owners, 'trip-9')).rejects.toThrow('TRIP_NOT_FOUND');
  });
});

describe('TripLinkService.applyDefaultShare (spec 159 FR 5)', () => {
  it('SHOULD ask for the default share of a target linked to a trip', async () => {
    const target = { id: 'tx-1', kind: 'TRANSACTION' as never };

    await setup.applyDefaultShare('trip-1', target);

    expect(defaultShareSpy).toHaveBeenCalledWith({ targets: [target], tripId: 'trip-1' });
  });

  it('SHOULD do nothing WHEN the row is not linked to a trip', async () => {
    await setup.applyDefaultShare(undefined, { id: 'tx-1', kind: 'TRANSACTION' as never });

    expect(defaultShareSpy).not.toHaveBeenCalled();
  });
});
