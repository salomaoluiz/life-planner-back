import { Test } from '@nestjs/testing';

import { FinanceInboxMapper } from '@finance/data/datasource/mapper/FinanceInboxMapper';
import { FinanceInboxItemWithToken } from '@finance/data/repository/datasource/IFinanceInboxDatasource';
import FinanceInboxItemEntityFixture from '@finance/domain/entity/mocks/FinanceInboxItemEntity.fixture';

import { FinanceInboxRepository } from './index';

// region Mocks

jest.mock('@finance/data/datasource/mapper/FinanceInboxMapper');

const inboxEntityMock = new FinanceInboxItemEntityFixture().build();
const inboxPersistenceMock = { id: inboxEntityMock.id } as FinanceInboxItemWithToken;
const inboxDatasourceMock = {
  countOpen: jest.fn().mockResolvedValue(2),
  create: jest.fn().mockResolvedValue(inboxPersistenceMock),
  deleteById: jest.fn().mockResolvedValue(undefined),
  deleteClosed: jest.fn().mockResolvedValue(3),
  deleteOpenGoalBefore: jest.fn().mockResolvedValue(2),
  findById: jest.fn().mockResolvedValue(inboxPersistenceMock),
  findGoalMonth: jest.fn().mockResolvedValue([inboxPersistenceMock]),
  findOpen: jest.fn().mockResolvedValue([inboxPersistenceMock]),
  findRecentApiItem: jest.fn().mockResolvedValue(inboxPersistenceMock),
  findReinvestmentForSync: jest.fn().mockResolvedValue([]),
  findReinvestmentMonth: jest.fn().mockResolvedValue([inboxPersistenceMock]),
  findReinvestmentMonthByOwners: jest.fn().mockResolvedValue([inboxPersistenceMock]),
  update: jest.fn().mockResolvedValue(inboxPersistenceMock),
};

// endregion Mocks

// region Spies

const mapperToDomainSpy = jest.mocked(FinanceInboxMapper.toDomain);

// endregion Spies

let setup: FinanceInboxRepository;

beforeEach(async () => {
  jest.clearAllMocks();
  mapperToDomainSpy.mockReturnValue(inboxEntityMock);
  inboxDatasourceMock.countOpen.mockResolvedValue(2);
  inboxDatasourceMock.create.mockResolvedValue(inboxPersistenceMock);
  inboxDatasourceMock.deleteClosed.mockResolvedValue(3);
  inboxDatasourceMock.findById.mockResolvedValue(inboxPersistenceMock);
  inboxDatasourceMock.findOpen.mockResolvedValue([inboxPersistenceMock]);
  inboxDatasourceMock.findRecentApiItem.mockResolvedValue(inboxPersistenceMock);
  inboxDatasourceMock.findReinvestmentMonth.mockResolvedValue([inboxPersistenceMock]);
  inboxDatasourceMock.findReinvestmentMonthByOwners.mockResolvedValue([inboxPersistenceMock]);
  inboxDatasourceMock.findReinvestmentForSync.mockResolvedValue([]);
  inboxDatasourceMock.update.mockResolvedValue(inboxPersistenceMock);

  const module = await Test.createTestingModule({
    providers: [
      FinanceInboxRepository,
      { provide: 'IFinanceInboxDatasource', useValue: inboxDatasourceMock },
    ],
  }).compile();

  setup = module.get(FinanceInboxRepository);
});

const mocks = {
  inboxDatasource: inboxDatasourceMock,
  inboxEntity: inboxEntityMock,
  inboxPersistence: inboxPersistenceMock,
};
const spies = { mapper: { toDomain: mapperToDomainSpy } };

export { mocks, setup, spies };
