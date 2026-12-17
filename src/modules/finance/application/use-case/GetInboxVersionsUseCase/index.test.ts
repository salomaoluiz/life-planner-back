import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetInboxVersionsUseCase } from './index';

const repositoryMock = { findVersions: jest.fn() };
const owners = [{ owner: OwnerType.USER, ownerId: 'user-id' }];

let setup: GetInboxVersionsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  repositoryMock.findVersions.mockResolvedValue([5]);

  const module = await Test.createTestingModule({
    providers: [
      GetInboxVersionsUseCase,
      { provide: 'IInboxVersionRepository', useValue: repositoryMock },
    ],
  }).compile();

  setup = module.get(GetInboxVersionsUseCase);
});

it('SHOULD return the versions the repository read, in order', async () => {
  expect(await setup.execute(owners)).toEqual([5]);
  expect(repositoryMock.findVersions).toHaveBeenCalledWith(owners);
});
