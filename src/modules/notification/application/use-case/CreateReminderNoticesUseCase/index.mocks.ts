import { Test } from '@nestjs/testing';

import { CreateReminderNoticesUseCase } from './index';

const notificationRepositoryMock = { create: jest.fn(), findExistingKeys: jest.fn() };

let setup: CreateReminderNoticesUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  notificationRepositoryMock.findExistingKeys.mockResolvedValue(new Set());
  const module = await Test.createTestingModule({
    providers: [
      CreateReminderNoticesUseCase,
      { provide: 'INotificationRepository', useValue: notificationRepositoryMock },
    ],
  }).compile();

  setup = module.get(CreateReminderNoticesUseCase);
});

const mocks = { notificationRepository: notificationRepositoryMock };

export { mocks, setup };
