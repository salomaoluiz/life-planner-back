import { Test } from '@nestjs/testing';

import { FindFamilyMemberUserIdsUseCase } from './index';

const familyMemberRepositoryMock = { findJoinedUserIds: jest.fn() };
let setup: FindFamilyMemberUserIdsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  familyMemberRepositoryMock.findJoinedUserIds.mockResolvedValue([]);
  const module = await Test.createTestingModule({
    providers: [
      FindFamilyMemberUserIdsUseCase,
      { provide: 'IFamilyMemberRepository', useValue: familyMemberRepositoryMock },
    ],
  }).compile();

  setup = module.get(FindFamilyMemberUserIdsUseCase);
});

export const mocks = { familyMemberRepository: familyMemberRepositoryMock };
export { setup };
