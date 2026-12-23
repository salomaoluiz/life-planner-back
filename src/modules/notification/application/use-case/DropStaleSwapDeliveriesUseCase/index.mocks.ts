import { Test } from '@nestjs/testing';

import { DropStaleSwapDeliveriesUseCase } from './index';

const notificationRepositoryMock = {
  findPendingSwapRequestDeliveries: jest.fn(),
  updateDeliveries: jest.fn(),
};

let setup: DropStaleSwapDeliveriesUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  notificationRepositoryMock.findPendingSwapRequestDeliveries.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      DropStaleSwapDeliveriesUseCase,
      { provide: 'INotificationRepository', useValue: notificationRepositoryMock },
    ],
  }).compile();

  setup = module.get(DropStaleSwapDeliveriesUseCase);
});

const mocks = { notificationRepository: notificationRepositoryMock };

export { mocks, setup };
