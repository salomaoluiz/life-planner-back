import { Test } from '@nestjs/testing';

import { FinanceRecurrenceMapper } from '@finance/data/datasource/mapper/FinanceRecurrenceMapper';
import { FinanceTransactionMapper } from '@finance/data/datasource/mapper/FinanceTransactionMapper';
import RecurrenceEntity from '@finance/domain/entity/RecurrenceEntity';
import TransactionEntity from '@finance/domain/entity/TransactionEntity';

import { FinanceRecurrenceRepository } from './index';

// region Mocks

jest.mock('@finance/data/datasource/mapper/FinanceRecurrenceMapper');
jest.mock('@finance/data/datasource/mapper/FinanceTransactionMapper');

const recurrenceDatasourceMock = {
  apply: jest.fn().mockResolvedValue('recurrence-1'),
  countBySource: jest.fn().mockResolvedValue(0),
  create: jest.fn().mockResolvedValue('recurrence-1'),
  createOccurrence: jest.fn().mockResolvedValue({ id: 'transaction-1' }),
  endManaged: jest.fn().mockResolvedValue({ ended: 1, ownerIds: ['owner-1'] }),
  exists: jest.fn().mockResolvedValue(false),
  findActiveManagedByTaskId: jest.fn().mockResolvedValue({ id: 'recurrence-1' }),
  findActiveTransferSeriesInto: jest.fn().mockResolvedValue([
    {
      amount_in: null,
      end_date: new Date('2027-06-05T00:00:00.000Z'),
      first_number: 1,
      frequency_interval: 1,
      frequency_unit: 'MONTH',
      last_generated_number: 2,
      skipped_numbers: [3],
      start_date: new Date('2026-08-05T00:00:00.000Z'),
      to_account_id: 'account-2',
      value: 50000,
    },
  ]),
  findById: jest.fn().mockResolvedValue({ id: 'recurrence-1' }),
  findByOwners: jest.fn().mockResolvedValue([{ id: 'recurrence-1' }]),
  findDue: jest.fn().mockResolvedValue([
    {
      credit_card_id: 'card-1',
      end_date: null,
      first_number: 1,
      frequency_interval: 1,
      frequency_unit: 'MONTH',
      id: 'recurrence-1',
      last_generated_number: 2,
      skipped_numbers: [3],
      start_date: new Date('2026-08-05T00:00:00.000Z'),
    },
  ]),
  findFutureNumbers: jest.fn().mockResolvedValue([{ occurrence_number: 7, recurrence_id: 'r-1' }]),
  findManagedByTaskIds: jest.fn().mockResolvedValue([{ id: 'recurrence-1' }]),
  findOccurrences: jest.fn().mockResolvedValue([{ id: 'transaction-1' }]),
  findRealStats: jest.fn().mockResolvedValue({
    highest_number: 4,
    last_date: new Date('2027-03-12T00:00:00.000Z'),
  }),
  materialize: jest.fn().mockResolvedValue(undefined),
  removeFrom: jest.fn().mockResolvedValue({ deleted: 0, detached: 0 }),
  skipNumber: jest.fn().mockResolvedValue(undefined),
  updateManaged: jest.fn().mockResolvedValue(undefined),
};

// endregion Mocks

const recurrenceMapperSpy = jest.mocked(FinanceRecurrenceMapper.toDomain);
const transactionMapperSpy = jest.mocked(FinanceTransactionMapper.toDomain);

let setup: FinanceRecurrenceRepository;

beforeEach(async () => {
  jest.clearAllMocks();
  recurrenceMapperSpy.mockReturnValue({ id: 'recurrence-1' } as RecurrenceEntity);
  transactionMapperSpy.mockReturnValue({ id: 'transaction-1' } as TransactionEntity);

  const module = await Test.createTestingModule({
    providers: [
      FinanceRecurrenceRepository,
      { provide: 'IFinanceRecurrenceDatasource', useValue: recurrenceDatasourceMock },
    ],
  }).compile();

  setup = module.get(FinanceRecurrenceRepository);
});

const mocks = { datasource: recurrenceDatasourceMock };
const spies = { recurrenceMapper: recurrenceMapperSpy, transactionMapper: transactionMapperSpy };

export { mocks, setup, spies };
