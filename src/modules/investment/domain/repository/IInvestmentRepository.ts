import { AssetDetail, AssetEntity, AssetListRow } from '@investment/domain/entity/AssetEntity';
import { ConversionDetail } from '@investment/domain/entity/ConversionEntity';
import {
  FixedIncomeAdjustmentEntity,
  FixedIncomeData,
  FixedIncomeRateEntity,
  FixedIncomeRateWrite,
  FixedIncomeTermsWrite,
} from '@investment/domain/entity/FixedIncomeEntity';
import { FeeInput, OperationEntity } from '@investment/domain/entity/OperationEntity';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { ValuationEntity } from '@investment/domain/entity/ValuationEntity';
import {
  InvestmentAssetClass,
  InvestmentAssetStatus,
  InvestmentFixedIncomeRedemptionKind,
  InvestmentOperationType,
  InvestmentSectorSource,
} from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Decimal8 } from '@shared/infra/decimal';

export interface CreateAssetRepositoryParams {
  assetClass: InvestmentAssetClass;
  currency: string;
  initialValuation?: { date: string; unitPrice: Decimal8 };
  name: string;
  owner: OwnerType;
  ownerId: string;
  score?: null | number;
  sector?: null | string;
  sectorSource?: InvestmentSectorSource | null;
  ticker: null | string;
}
// Spec 105: the contribution of a new calculated title (the asset id exists only after the insert).
export interface CreateFixedIncomeTitleRepositoryParams {
  asset: CreateAssetRepositoryParams;
  contribution: Omit<WriteOperationRepositoryParams, 'assetId'>;
  rate: FixedIncomeRateWrite;
  terms: FixedIncomeTermsWrite;
}
export interface SaveFixedIncomeTermsRepositoryParams {
  assetId: string;
  convert: boolean;
  rate?: FixedIncomeRateWrite;
  terms: FixedIncomeTermsWrite;
}
// Every fixed income write recalculates the redemptions in its own transaction and throws
// `FixedIncomeRedemptionTooLargeError` (writing nothing) when one no longer fits.
export interface AssetLookup {
  assetClass: InvestmentAssetClass;
  id: string;
  name: string;
  ticker: null | string;
}
export type IInvestmentRepository = {
  createAsset(params: CreateAssetRepositoryParams): Promise<AssetEntity>;
  createFixedIncomeRate(assetId: string, rate: FixedIncomeRateWrite): Promise<void>;
  createFixedIncomeTitle(
    params: CreateFixedIncomeTitleRepositoryParams,
  ): Promise<{ assetId: string; operationId: string }>;
  // Spec 112: deletes both operations, the cash row, the destination's fraction sale and its row, and reactivates the
  // origin in one transaction. Throws `NegativePositionError` when the destination sold the converted quotas.
  deleteConversion(id: string): Promise<void>;
  deleteFixedIncomeAdjustment(assetId: string, id: string): Promise<void>;
  deleteFixedIncomeRate(assetId: string, id: string): Promise<void>;
  findConversionById(id: string): Promise<ConversionDetail | undefined>;
  // The conversions where any of the assets is the origin or the destination.
  findConversionsByAssetIds(assetIds: string[]): Promise<ConversionDetail[]>;
  findFixedIncomeAdjustmentById(id: string): Promise<FixedIncomeAdjustmentEntity | undefined>;
  findFixedIncomeByAssetIds(assetIds: string[]): Promise<Map<string, FixedIncomeData>>;
  findFixedIncomeRateById(id: string): Promise<FixedIncomeRateEntity | undefined>;
  saveFixedIncomeTerms(params: SaveFixedIncomeTermsRepositoryParams): Promise<void>;
  updateFixedIncomeRate(assetId: string, id: string, rate: FixedIncomeRateWrite): Promise<void>;
  upsertFixedIncomeAdjustment(assetId: string, date: string, grossAmount: number): Promise<void>;
  // Deletes the asset, its operations, fees, valuations and the linked finance rows in one transaction.
  deleteAsset(id: string): Promise<void>;
  // Same for every asset of the owner; idempotent, returns the assets deleted.
  deleteAssetsByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<number>;
  deleteOperation(id: string): Promise<void>;
  deleteValuation(id: string): Promise<void>;
  existsByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<boolean>;
  findAccountForOperation(id: string): Promise<OperationAccount | undefined>;
  findAssetById(id: string): Promise<AssetDetail | undefined>;
  findAssetByTicker(
    owner: OwnerType,
    ownerId: string,
    ticker: string,
  ): Promise<AssetEntity | undefined>;
  // Spec 170 FR 26: BR_STOCK / BR_REIT assets with a ticker and no sector, any owner, for the one-off backfill.
  findAssetsWithoutSector(): Promise<
    { assetClass: InvestmentAssetClass; id: string; ticker: string }[]
  >;
  // Spec 134: id, ticker, name and class of each asset, one query (none for no ids).
  findAssetLookups(ids: string[]): Promise<AssetLookup[]>;
  findAssetsByOwners(owners: OwnerAccess[], status: InvestmentAssetStatus): Promise<AssetListRow[]>;
  // Spec 161: the assets (any status) with their operations and latest valuation, ids that do not exist are skipped.
  findAssetRowsByIds(ids: string[]): Promise<AssetListRow[]>;
  findOperationById(id: string): Promise<OperationEntity | undefined>;
  findOperationByTransactionId(
    transactionId: string,
  ): Promise<{ assetId: string; operationId: string } | undefined>;
  findValuationById(id: string): Promise<undefined | ValuationEntity>;
  // Spec 110: the valuations of the assets, oldest first, one list per requested asset (empty when none).
  findValuationsByAssets(assetIds: string[]): Promise<Map<string, ValuationEntity[]>>;
  updateAsset(params: UpdateAssetRepositoryParams): Promise<AssetEntity>;
  upsertValuation(params: UpsertValuationRepositoryParams): Promise<ValuationEntity>;
  // One database transaction: operation, fees, linked finance row, ledger balance and the never-negative check.
  // Throws `NegativePositionError` (and writes nothing) when the position would go below zero.
  writeOperation(params: WriteOperationRepositoryParams): Promise<string>;
  // Spec 108: a split, reverse split or bonus in one database transaction (no finance row). Throws
  // `NegativePositionError`, `NoPositionError` or `FractionSaleBreaksError` and writes nothing.
  writeEvent(params: WriteEventRepositoryParams): Promise<string>;
  // Spec 112: a conversion (create or edit) in one database transaction; returns its id. Throws
  // `NoPositionError`, `ConversionLaterOperationsError`, `NegativePositionError` or `FractionSaleBreaksError`.
  writeConversion(params: WriteConversionRepositoryParams): Promise<string>;
};
export interface OperationAccount {
  archived: boolean;
  currency: string;
  id: string;
  owner: OwnerType;
  ownerId: string;
}

// `undefined` = unchanged, `null` = clear.
export interface UpdateAssetRepositoryParams {
  archivedAt?: Date | null;
  assetClass?: InvestmentAssetClass;
  currency?: string;
  id: string;
  name?: string;
  owner?: OwnerType;
  ownerId?: string;
  score?: null | number;
  sector?: null | string;
  sectorSource?: InvestmentSectorSource | null;
  status?: InvestmentAssetStatus;
  ticker?: null | string;
}
export interface UpsertValuationRepositoryParams {
  assetId: string;
  date: string;
  unitPrice: Decimal8;
}
export interface WriteConversionRepositoryParams {
  accountId: null | string;
  // Description of the cash finance row.
  assetLabel: string;
  cashAmount: null | number;
  cashReferenceUnitValue: Decimal8 | null;
  // Set when editing (the destination can't change).
  conversionId?: string;
  currency: string;
  date: string;
  destination: { assetId: string } | { newAsset: CreateAssetRepositoryParams };
  fromAssetId: string;
  generateTransaction: boolean;
  ratioFrom: Decimal8;
  ratioTo: Decimal8;
}
export interface WriteEventRepositoryParams {
  assetId: string;
  bonusPercent: Decimal8 | null;
  bonusUnitCost: Decimal8 | null;
  date: string;
  // Set when approving a suggestion.
  decidedBy?: string;
  eventSuggestionId?: string;
  // Set when editing.
  operationId?: string;
  ratioFrom: Decimal8 | null;
  ratioTo: Decimal8 | null;
  type: InvestmentOperationType;
}
export interface WriteOperationRepositoryParams {
  accountId: null | string;
  assetId: string;
  // Description of the linked finance row: the ticker, or the name when there is none.
  assetLabel: string;
  currency: string;
  date: string;
  fees: FeeInput[];
  feesTotal: number;
  // BRL per USD as a decimal string; null when the asset is in BRL or the rate is unknown.
  fxRate: null | string;
  generateTransaction: boolean;
  // Spec 108 FR 15: the event whose fraction this SELL sells.
  fractionOfOperationId?: string;
  gross: number;
  // Spec 105: set on the SELL rows of calculated titles.
  netAmount?: null | number;
  // Set when editing.
  operationId?: string;
  quantity: Decimal8;
  redemptionKind?: InvestmentFixedIncomeRedemptionKind | null;
  total: number;
  type: InvestmentOperationType;
  unitPrice: Decimal8;
}
