import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  categoryFixture,
  categoryRepositorySpies,
  placeFixture,
  placeRepositorySpies,
  visitedFixture,
} from '@travel/domain/entity/mocks/place.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { UpdatePlaceCategoryUseCase } from './index';

export const tripSpies = tripRepositorySpies();
export const placeSpies = placeRepositorySpies();
export const categorySpies = categoryRepositorySpies();
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export const archivedFamily = [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }];
export { categoryFixture, placeFixture, tripFixture, visitedFixture };

export let setup: UpdatePlaceCategoryUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  tripSpies.findById.mockResolvedValue(tripFixture());
  placeSpies.findById.mockResolvedValue(placeFixture());

  const module = await Test.createTestingModule({
    providers: [
      UpdatePlaceCategoryUseCase,
      { provide: 'ITripPlaceCategoryRepository', useValue: categorySpies },
    ],
  }).compile();

  setup = module.get(UpdatePlaceCategoryUseCase);
});
