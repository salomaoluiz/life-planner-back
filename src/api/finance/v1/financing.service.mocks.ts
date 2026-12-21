import { Test } from '@nestjs/testing';

import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { FinancingService } from '@api/finance/v1/financing.service';
import { stateOf } from '@finance/application/service/FinancingAccess/index.mocks';
import { AdjustFinancingBalanceUseCase } from '@finance/application/use-case/AdjustFinancingBalanceUseCase';
import { AmortizeFinancingUseCase } from '@finance/application/use-case/AmortizeFinancingUseCase';
import { ChangeFinancingTermUseCase } from '@finance/application/use-case/ChangeFinancingTermUseCase';
import { CreateFinancingUseCase } from '@finance/application/use-case/CreateFinancingUseCase';
import { DeleteFinancingEventUseCase } from '@finance/application/use-case/DeleteFinancingEventUseCase';
import { DeleteFinancingUseCase } from '@finance/application/use-case/DeleteFinancingUseCase';
import { GetFinancingHistoryUseCase } from '@finance/application/use-case/GetFinancingHistoryUseCase';
import { GetFinancingsUseCase } from '@finance/application/use-case/GetFinancingsUseCase';
import { GetFinancingUseCase } from '@finance/application/use-case/GetFinancingUseCase';
import { PreviewFinancingUseCase } from '@finance/application/use-case/PreviewFinancingUseCase';
import { SimulateFinancingUseCase } from '@finance/application/use-case/SimulateFinancingUseCase';
import { UpdateFinancingUseCase } from '@finance/application/use-case/UpdateFinancingUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const state = stateOf();
const useCases = {
  adjust: { execute: jest.fn() },
  amortize: { execute: jest.fn() },
  changeTerm: { execute: jest.fn() },
  create: { execute: jest.fn() },
  delete: { execute: jest.fn() },
  deleteEvent: { execute: jest.fn() },
  get: { execute: jest.fn() },
  getAll: { execute: jest.fn() },
  history: { execute: jest.fn() },
  preview: { execute: jest.fn() },
  simulate: { execute: jest.fn() },
  update: { execute: jest.fn() },
};
const access = { resolve: jest.fn() };
let setup: FinancingService;

beforeEach(async () => {
  jest.clearAllMocks();
  access.resolve.mockResolvedValue(owners);
  for (const key of ['adjust', 'changeTerm', 'create', 'deleteEvent', 'update'] as const) {
    useCases[key].execute.mockResolvedValue(state);
  }
  useCases.amortize.execute.mockResolvedValue({ state, transactionId: 'transaction-1' });
  useCases.get.execute.mockResolvedValue({ history: { items: [], nextCursor: null }, state });
  useCases.getAll.execute.mockResolvedValue({
    states: [state],
    totals: { balance: 1, interestPaidYear: 2, nextInstallments: 3 },
  });
  useCases.history.execute.mockResolvedValue({ items: [], nextCursor: null });
  useCases.preview.execute.mockResolvedValue({ rows: [] });
  useCases.simulate.execute.mockResolvedValue({ balance: 1 });

  const module = await Test.createTestingModule({
    providers: [
      FinancingService,
      { provide: AdjustFinancingBalanceUseCase, useValue: useCases.adjust },
      { provide: AmortizeFinancingUseCase, useValue: useCases.amortize },
      { provide: ChangeFinancingTermUseCase, useValue: useCases.changeTerm },
      { provide: CreateFinancingUseCase, useValue: useCases.create },
      { provide: DeleteFinancingEventUseCase, useValue: useCases.deleteEvent },
      { provide: DeleteFinancingUseCase, useValue: useCases.delete },
      { provide: FinanceAccessService, useValue: access },
      { provide: GetFinancingHistoryUseCase, useValue: useCases.history },
      { provide: GetFinancingUseCase, useValue: useCases.get },
      { provide: GetFinancingsUseCase, useValue: useCases.getAll },
      { provide: PreviewFinancingUseCase, useValue: useCases.preview },
      { provide: SimulateFinancingUseCase, useValue: useCases.simulate },
      { provide: UpdateFinancingUseCase, useValue: useCases.update },
    ],
  }).compile();

  setup = module.get(FinancingService);
});

const mocks = { context: { locale: 'pt-BR' as const, today: '2027-01-15' }, owners, state };

export { mocks, setup, useCases };
