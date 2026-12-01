import { Test } from '@nestjs/testing';

import { ResendUnconfirmedDeliveriesUseCase } from './index';

// region Mocks

const notificationRepositoryMock = { applyResends: jest.fn(), findDueResends: jest.fn() };
const notificationDeviceRepositoryMock = { deleteMany: jest.fn() };
const pushSenderMock = { sendWeb: jest.fn() };
const ackSignerMock = { sign: jest.fn((id: string) => `token-${id}`), verify: jest.fn() };

// endregion Mocks

let setup: ResendUnconfirmedDeliveriesUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  notificationRepositoryMock.findDueResends.mockResolvedValue([]);
  pushSenderMock.sendWeb.mockResolvedValue({ ok: true });
  const module = await Test.createTestingModule({
    providers: [
      ResendUnconfirmedDeliveriesUseCase,
      { provide: 'INotificationRepository', useValue: notificationRepositoryMock },
      { provide: 'INotificationDeviceRepository', useValue: notificationDeviceRepositoryMock },
      { provide: 'IPushSender', useValue: pushSenderMock },
      { provide: 'IAckSigner', useValue: ackSignerMock },
    ],
  }).compile();

  setup = module.get(ResendUnconfirmedDeliveriesUseCase);
});

const mocks = {
  notificationDeviceRepository: notificationDeviceRepositoryMock,
  notificationRepository: notificationRepositoryMock,
  pushSender: pushSenderMock,
};

export { mocks, setup };
