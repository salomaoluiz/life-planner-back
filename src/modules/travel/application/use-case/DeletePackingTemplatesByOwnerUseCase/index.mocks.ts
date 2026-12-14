import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  packingTemplateFixture,
  packingTemplateRepositorySpies,
} from '@travel/domain/entity/mocks/packing.fixture';

import { DeletePackingTemplatesByOwnerUseCase } from './index';

export const templateSpies = packingTemplateRepositorySpies();
export const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export const archivedOwners = [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }];
export { packingTemplateFixture };

export let setup: DeletePackingTemplatesByOwnerUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      DeletePackingTemplatesByOwnerUseCase,
      { provide: 'ITripPackingTemplateRepository', useValue: templateSpies },
    ],
  }).compile();

  setup = module.get(DeletePackingTemplatesByOwnerUseCase);
});
