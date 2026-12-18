import { Test } from '@nestjs/testing';

import { ReinvestmentSettingsMapper } from '@finance/data/datasource/mapper/ReinvestmentSettingsMapper';
import { ReinvestmentSettingsRow } from '@finance/data/repository/datasource/IReinvestmentSettingsDatasource';
import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { ReinvestmentSettingsRepository } from './index';

jest.mock('@finance/data/datasource/mapper/ReinvestmentSettingsMapper');

const entityMock = new InvestmentReinvestmentSettingsEntity({
  accountId: 'account-1',
  categoryId: 'category-1',
  enabled: true,
  owner: OwnerType.USER,
  ownerId: 'user-1',
  updatedAt: new Date('2026-12-01T10:00:00.000Z'),
});
const rowMock: ReinvestmentSettingsRow = {
  account_id: 'account-1',
  category_id: 'category-1',
  enabled: true,
  owner: 'USER',
  owner_id: 'user-1',
  updated_at: new Date('2026-12-01T10:00:00.000Z'),
};
const datasourceMock = {
  deleteByOwner: jest.fn(),
  find: jest.fn(),
  findByOwners: jest.fn(),
  upsert: jest.fn(),
};
let setup: ReinvestmentSettingsRepository;
const mapperToDomainSpy = jest.mocked(ReinvestmentSettingsMapper.toDomain);

beforeEach(async () => {
  jest.clearAllMocks();
  mapperToDomainSpy.mockReturnValue(entityMock);
  datasourceMock.deleteByOwner.mockResolvedValue(1);
  datasourceMock.find.mockResolvedValue(rowMock);
  datasourceMock.findByOwners.mockResolvedValue([rowMock]);
  datasourceMock.upsert.mockResolvedValue(rowMock);

  const module = await Test.createTestingModule({
    providers: [
      ReinvestmentSettingsRepository,
      { provide: 'IReinvestmentSettingsDatasource', useValue: datasourceMock },
    ],
  }).compile();

  setup = module.get(ReinvestmentSettingsRepository);
});

export { mocks, setup, spies };

const mocks = { datasource: datasourceMock, entity: entityMock, row: rowMock };
const spies = { mapper: { toDomain: mapperToDomainSpy } };
