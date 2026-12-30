import { Test } from '@nestjs/testing';

import { CreateEventNoticesUseCase } from './index';

const notificationRepositoryMock = { create: jest.fn() };

let setup: CreateEventNoticesUseCase;

beforeEach(async () => {
  jest.clearAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      CreateEventNoticesUseCase,
      { provide: 'INotificationRepository', useValue: notificationRepositoryMock },
    ],
  }).compile();

  setup = module.get(CreateEventNoticesUseCase);
});

const mocks = { notificationRepository: notificationRepositoryMock };

export { mocks, setup };
