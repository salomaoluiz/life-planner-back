import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  checklistItemFixture,
  checklistRepositorySpies,
  checklistTemplateFixture,
  checklistTemplateRepositorySpies,
} from '@travel/domain/entity/mocks/checklist.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { DeleteChecklistTemplatesByOwnerUseCase } from './index';

export const tripSpies = tripRepositorySpies();
export const checklistSpies = checklistRepositorySpies();
export const templateSpies = checklistTemplateRepositorySpies();
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export const archivedOwners = [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }];
export { checklistItemFixture, checklistTemplateFixture, tripFixture };

export let setup: DeleteChecklistTemplatesByOwnerUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  checklistSpies.withTripLock.mockImplementation(
    async (_id: string, work: () => Promise<unknown>) => work(),
  );
  tripSpies.findById.mockResolvedValue(tripFixture());
  checklistSpies.listByTrip.mockResolvedValue([]);
  checklistSpies.createMany.mockImplementation(async (_t: string, items: object[]) =>
    items.map((item, index) => checklistItemFixture({ ...item, id: `i-${index}` })),
  );
  templateSpies.findById.mockResolvedValue(checklistTemplateFixture());

  const module = await Test.createTestingModule({
    providers: [
      DeleteChecklistTemplatesByOwnerUseCase,
      { provide: 'ITripRepository', useValue: tripSpies },
      { provide: 'ITripChecklistRepository', useValue: checklistSpies },
      { provide: 'ITripChecklistTemplateRepository', useValue: templateSpies },
    ],
  }).compile();

  setup = module.get(DeleteChecklistTemplatesByOwnerUseCase);
});
