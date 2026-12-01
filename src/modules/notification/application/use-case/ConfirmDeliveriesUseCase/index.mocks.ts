import { Test } from '@nestjs/testing';

import { ConfirmDeliveriesUseCase } from './index';

// region Mocks

const notificationRepositoryMock = { confirmDeliveries: jest.fn() };
const ackSignerMock = { sign: jest.fn(), verify: jest.fn() };

// endregion Mocks

let setup: ConfirmDeliveriesUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  notificationRepositoryMock.confirmDeliveries.mockResolvedValue(1);
  ackSignerMock.verify.mockImplementation((_id: string, token: string) => token === 'good');
  const module = await Test.createTestingModule({
    providers: [
      ConfirmDeliveriesUseCase,
      { provide: 'INotificationRepository', useValue: notificationRepositoryMock },
      { provide: 'IAckSigner', useValue: ackSignerMock },
    ],
  }).compile();

  setup = module.get(ConfirmDeliveriesUseCase);
});

const mocks = { ackSigner: ackSignerMock, notificationRepository: notificationRepositoryMock };

export { mocks, setup };
