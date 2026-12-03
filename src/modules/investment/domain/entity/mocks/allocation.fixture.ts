import { emptyContext, QuoteContext, quoteKey } from '@investment/application/service/QuoteContext';
import { AssetListRow } from '@investment/domain/entity/AssetEntity';
import {
  assetFixture,
  listRowFixture,
  operationFixture,
  quoteFixture,
} from '@investment/domain/entity/mocks/investment.fixture';
import { InvestmentAssetClass } from '@investment/domain/enum';
import { IAllocationRepository } from '@investment/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Decimal8 } from '@shared/infra/decimal';

export const allocationOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-archived' },
  { owner: OwnerType.FAMILY, ownerId: 'fam' },
];

export function allocationRepositorySpies(): Record<keyof IAllocationRepository, jest.Mock> {
  return {
    deleteByOwner: jest.fn(),
    findSettings: jest.fn(),
    findTargets: jest.fn(),
    replaceTargets: jest.fn(),
    upsertSettings: jest.fn(),
  };
}
// 100 units bought at R$ 10 of a B3 ticker; the stored quote (R$ 10.53) values it at R$ 1.053.
export function allocationContext(tickers: string[]): QuoteContext {
  return {
    ...emptyContext(new Date('2026-11-04T18:00:00Z')),
    quotes: new Map(tickers.map((ticker) => [quoteKey('B3', ticker), quoteFixture({ ticker })])),
  };
}
export function allocationRow(
  ticker: string,
  assetClass: InvestmentAssetClass,
  overrides: Partial<AssetListRow> = {},
): AssetListRow {
  const asset = assetFixture({ assetClass, score: null, ticker });
  const buy = operationFixture({
    assetId: asset.id,
    quantity: Decimal8.parse('100'),
    total: 100_000,
    unitPrice: Decimal8.parse('10'),
  });

  return listRowFixture({ ...asset, operations: [buy], ...overrides });
}
