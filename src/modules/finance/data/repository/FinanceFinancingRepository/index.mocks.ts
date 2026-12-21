import { Test } from '@nestjs/testing';

import { FinancingMapper } from '@finance/data/datasource/mapper/FinancingMapper';
import FinancingEntity from '@finance/domain/entity/FinancingEntity';
import FinancingEventEntity from '@finance/domain/entity/FinancingEventEntity';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { FinanceFinancingRepository } from './index';

jest.mock('@finance/data/datasource/mapper/FinancingMapper');

const entityMock = new FinancingEntity({
  accountId: 'account-1',
  amortizationMode: 'REDUCE_INSTALLMENT',
  categoryId: 'category-1',
  createdAt: new Date('2026-12-01T10:00:00.000Z'),
  fees: [],
  id: 'financing-1',
  installments: 10,
  name: 'Car',
  owner: OwnerType.USER,
  ownerId: 'user-1',
  paymentDay: 5,
  principal: 1000,
  rateUnit: 'MONTH',
  rateValue: 1.49,
  startMonth: '2027-01',
  updatedAt: new Date('2026-12-01T10:00:00.000Z'),
});
const eventMock = new FinancingEventEntity({
  createdAt: new Date('2026-12-01T10:00:00.000Z'),
  date: '2027-01-20',
  financingId: 'financing-1',
  id: 'event-1',
  kind: 'TERM_CHANGE',
});
const accessMock = { owner: OwnerType.USER, ownerId: 'user-1' } as OwnerAccess;
const datasourceMock = {
  count: jest.fn(),
  create: jest.fn(),
  createEvent: jest.fn(),
  deleteById: jest.fn(),
  deleteByOwner: jest.fn(),
  deleteEvent: jest.fn(),
  findActive: jest.fn(),
  findById: jest.fn(),
  findByOwners: jest.fn(),
  findEventById: jest.fn(),
  findEvents: jest.fn(),
  findPayments: jest.fn(),
  findTransactionFinancingId: jest.fn(),
  unlinkTransaction: jest.fn(),
  update: jest.fn(),
};
const spies = {
  datasource: datasourceMock,
  eventToDomain: jest.mocked(FinancingMapper.eventToDomain),
  paymentToDomain: jest.mocked(FinancingMapper.paymentToDomain),
  toDomain: jest.mocked(FinancingMapper.toDomain),
};
const mocks = { access: accessMock, entity: entityMock, event: eventMock };

let setup: FinanceFinancingRepository;

beforeEach(async () => {
  jest.clearAllMocks();
  spies.toDomain.mockReturnValue(entityMock);
  spies.eventToDomain.mockReturnValue(eventMock);
  spies.paymentToDomain.mockReturnValue({
    amount: 1,
    date: '2027-01-10',
    description: 'd',
    eventId: null,
    financingId: 'financing-1',
    mode: null,
    month: '2027-01',
    transactionId: 't1',
  });
  const module = await Test.createTestingModule({
    providers: [
      FinanceFinancingRepository,
      { provide: 'IFinanceFinancingDatasource', useValue: datasourceMock },
    ],
  }).compile();

  setup = module.get(FinanceFinancingRepository);
});

export { mocks, setup, spies };
