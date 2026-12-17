import { Test } from '@nestjs/testing';

import { GetNotificationLocaleUseCase } from './index';

const notificationPreferenceRepositoryMock = { find: jest.fn() };
let setup: GetNotificationLocaleUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  notificationPreferenceRepositoryMock.find.mockResolvedValue({ locale: 'pt-BR' });
  const module = await Test.createTestingModule({
    providers: [
      GetNotificationLocaleUseCase,
      {
        provide: 'INotificationPreferenceRepository',
        useValue: notificationPreferenceRepositoryMock,
      },
    ],
  }).compile();

  setup = module.get(GetNotificationLocaleUseCase);
});

export const mocks = { notificationPreferenceRepository: notificationPreferenceRepositoryMock };
export { setup };
