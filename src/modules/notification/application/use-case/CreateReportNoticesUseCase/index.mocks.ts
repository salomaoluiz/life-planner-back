import { Test } from '@nestjs/testing';

import { CreateReportNoticesUseCase } from './index';

const notificationRepositoryMock = { create: jest.fn(), findExistingKeys: jest.fn() };

let setup: CreateReportNoticesUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  notificationRepositoryMock.findExistingKeys.mockResolvedValue(new Set());
  const module = await Test.createTestingModule({
    providers: [
      CreateReportNoticesUseCase,
      { provide: 'INotificationRepository', useValue: notificationRepositoryMock },
    ],
  }).compile();

  setup = module.get(CreateReportNoticesUseCase);
});

const mocks = { notificationRepository: notificationRepositoryMock };

export { mocks, setup };
