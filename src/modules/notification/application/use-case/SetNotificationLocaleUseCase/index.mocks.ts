import { Test } from '@nestjs/testing';

import { SetNotificationLocaleUseCase } from './index';

const notificationPreferenceRepositoryMock = { save: jest.fn() };
let setup: SetNotificationLocaleUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  const module = await Test.createTestingModule({
    providers: [
      SetNotificationLocaleUseCase,
      {
        provide: 'INotificationPreferenceRepository',
        useValue: notificationPreferenceRepositoryMock,
      },
    ],
  }).compile();

  setup = module.get(SetNotificationLocaleUseCase);
});

export const mocks = { notificationPreferenceRepository: notificationPreferenceRepositoryMock };
export { setup };
