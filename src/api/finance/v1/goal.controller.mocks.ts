import { Test } from '@nestjs/testing';

import { FinanceEtagGuard } from '@api/finance/v1/finance-etag';
import { GoalController } from '@api/finance/v1/goal.controller';
import { GoalService } from '@api/finance/v1/goal.service';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = '0b6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d';
const id = '1c6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d';
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const serviceMock = {
  create: jest.fn(),
  delete: jest.fn(),
  findAll: jest.fn(),
  findById: jest.fn(),
  preview: jest.fn(),
  update: jest.fn(),
};
let setup: GoalController;

beforeEach(async () => {
  jest.clearAllMocks();
  for (const fn of Object.values(serviceMock)) {
    fn.mockResolvedValue(result);
  }

  const module = await Test.createTestingModule({
    controllers: [GoalController],
    providers: [{ provide: GoalService, useValue: serviceMock }],
  })
    .overrideGuard(FinanceEtagGuard)
    .useValue({ canActivate: () => true })
    .compile();

  setup = module.get(GoalController);
});

const mocks = { id, request, result, service: serviceMock, userId };

export { mocks, setup };
