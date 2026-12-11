import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  checklistItemFixture,
  checklistRepositorySpies,
} from '@travel/domain/entity/mocks/checklist.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { ClearChecklistItemDoneUseCase } from './index';

export const tripSpies = tripRepositorySpies();
export const checklistSpies = checklistRepositorySpies();
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export const archivedOwners = [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }];
export { checklistItemFixture, tripFixture };

export let setup: ClearChecklistItemDoneUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  checklistSpies.withTripLock.mockImplementation(
    async (_id: string, work: () => Promise<unknown>) => work(),
  );
  tripSpies.findById.mockResolvedValue(tripFixture());
  checklistSpies.findById.mockResolvedValue(checklistItemFixture());

  const module = await Test.createTestingModule({
    providers: [
      ClearChecklistItemDoneUseCase,
      { provide: 'ITripRepository', useValue: tripSpies },
      { provide: 'ITripChecklistRepository', useValue: checklistSpies },
    ],
  }).compile();

  setup = module.get(ClearChecklistItemDoneUseCase);
});
