import { Test } from '@nestjs/testing';

import { UpdateUserLanguageUseCase } from './index';

const userRepositoryMock = { existsById: jest.fn(), updateLanguage: jest.fn() };
let setup: UpdateUserLanguageUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  userRepositoryMock.existsById.mockResolvedValue(true);
  userRepositoryMock.updateLanguage.mockResolvedValue({ id: 'user-1', language: 'pt-BR' });

  const module = await Test.createTestingModule({
    providers: [
      UpdateUserLanguageUseCase,
      { provide: 'IUserRepository', useValue: userRepositoryMock },
    ],
  }).compile();

  setup = module.get(UpdateUserLanguageUseCase);
});

export const mocks = { userRepository: userRepositoryMock };
export { setup };
