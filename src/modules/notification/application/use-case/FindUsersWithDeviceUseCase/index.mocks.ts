import { Test } from '@nestjs/testing';

import { FindUsersWithDeviceUseCase } from './index';

const notificationDeviceRepositoryMock = { findUserIdsWithDevice: jest.fn() };
let setup: FindUsersWithDeviceUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  notificationDeviceRepositoryMock.findUserIdsWithDevice.mockResolvedValue([]);
  const module = await Test.createTestingModule({
    providers: [
      FindUsersWithDeviceUseCase,
      { provide: 'INotificationDeviceRepository', useValue: notificationDeviceRepositoryMock },
    ],
  }).compile();

  setup = module.get(FindUsersWithDeviceUseCase);
});

export const mocks = { notificationDeviceRepository: notificationDeviceRepositoryMock };
export { setup };
