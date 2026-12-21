import { Test } from '@nestjs/testing';

import { FinanceEtagGuard } from '@api/finance/v1/finance-etag';
import { FinancingController } from '@api/finance/v1/financing.controller';
import { FinancingService } from '@api/finance/v1/financing.service';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = '0b6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d';
const id = '1c6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d';
const eventId = '2d6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d';
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const serviceMock = {
  adjustBalance: jest.fn(),
  amortize: jest.fn(),
  changeTerm: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  deleteEvent: jest.fn(),
  findAll: jest.fn(),
  findById: jest.fn(),
  history: jest.fn(),
  preview: jest.fn(),
  simulate: jest.fn(),
  update: jest.fn(),
};
let setup: FinancingController;

beforeEach(async () => {
  jest.clearAllMocks();
  for (const fn of Object.values(serviceMock)) {
    fn.mockResolvedValue(result);
  }

  const module = await Test.createTestingModule({
    controllers: [FinancingController],
    providers: [{ provide: FinancingService, useValue: serviceMock }],
  })
    .overrideGuard(FinanceEtagGuard)
    .useValue({ canActivate: () => true })
    .compile();

  setup = module.get(FinancingController);
});

const mocks = { eventId, id, request, result, service: serviceMock, userId };

export { mocks, setup };
