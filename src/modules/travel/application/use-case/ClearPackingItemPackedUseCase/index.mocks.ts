import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  packingItemFixture,
  packingRepositorySpies,
} from '@travel/domain/entity/mocks/packing.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { ClearPackingItemPackedUseCase } from './index';

export const tripSpies = tripRepositorySpies();
export const packingSpies = packingRepositorySpies();
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export const archivedOwners = [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }];
export { packingItemFixture, tripFixture };

export let setup: ClearPackingItemPackedUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  packingSpies.withTripLock.mockImplementation(async (_id: string, work: () => Promise<unknown>) =>
    work(),
  );
  tripSpies.findById.mockResolvedValue(tripFixture());
  packingSpies.findById.mockResolvedValue(packingItemFixture());

  const module = await Test.createTestingModule({
    providers: [
      ClearPackingItemPackedUseCase,
      { provide: 'ITripRepository', useValue: tripSpies },
      { provide: 'ITripPackingRepository', useValue: packingSpies },
    ],
  }).compile();

  setup = module.get(ClearPackingItemPackedUseCase);
});
