import { Test } from '@nestjs/testing';

import { ReinvestmentSettingsController } from '@api/investment/v1/reinvestment-settings.controller';
import { ReinvestmentSettingsService } from '@api/investment/v1/reinvestment-settings.service';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = '0b6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d';
const familyId = '1c6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d';
const outputMock = {
  accountId: '2c6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d',
  categoryId: null,
  enabled: true,
  owner: 'USER',
  ownerId: userId,
  preview: { amountCents: 30000, missingFxCount: 0, month: '2026-12', receivedCents: 28000 },
};
const serviceMock = { get: jest.fn(), set: jest.fn() };
let setup: ReinvestmentSettingsController;

beforeEach(async () => {
  jest.clearAllMocks();
  serviceMock.get.mockResolvedValue(outputMock);
  serviceMock.set.mockResolvedValue(outputMock);
  const module = await Test.createTestingModule({
    controllers: [ReinvestmentSettingsController],
    providers: [{ provide: ReinvestmentSettingsService, useValue: serviceMock }],
  }).compile();

  setup = module.get(ReinvestmentSettingsController);
});

export const mocks = {
  familyId,
  output: outputMock,
  request: { user: { id: userId } } as unknown as JwtPayload & Request,
  service: serviceMock,
  userId,
};
export { setup };
