import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  packingItemFixture,
  packingRepositorySpies,
  packingTemplateFixture,
  packingTemplateRepositorySpies,
} from '@travel/domain/entity/mocks/packing.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { SaveTripPackingAsTemplateUseCase } from './index';

export const tripSpies = tripRepositorySpies();
export const packingSpies = packingRepositorySpies();
export const templateSpies = packingTemplateRepositorySpies();
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export const archivedOwners = [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }];
export { packingItemFixture, packingTemplateFixture, tripFixture };

export let setup: SaveTripPackingAsTemplateUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  packingSpies.withTripLock.mockImplementation(async (_id: string, work: () => Promise<unknown>) =>
    work(),
  );
  tripSpies.findById.mockResolvedValue(tripFixture());
  packingSpies.findById.mockResolvedValue(packingItemFixture());

  const module = await Test.createTestingModule({
    providers: [
      SaveTripPackingAsTemplateUseCase,
      { provide: 'ITripRepository', useValue: tripSpies },
      { provide: 'ITripPackingRepository', useValue: packingSpies },
      { provide: 'ITripPackingTemplateRepository', useValue: templateSpies },
    ],
  }).compile();

  setup = module.get(SaveTripPackingAsTemplateUseCase);
});
