import { Inject, Injectable } from '@nestjs/common';

import { InvestmentAsset } from '@db/client';
import { InvestmentMapper } from '@investment/data/datasource/mapper/InvestmentMapper';
import {
  IInvestmentDatasource,
  WriteOperationDatasourceParams,
} from '@investment/data/repository/datasource/IInvestmentDatasource';
import { AssetDetail, AssetEntity, AssetListRow } from '@investment/domain/entity/AssetEntity';
import { ConversionDetail } from '@investment/domain/entity/ConversionEntity';
import {
  FixedIncomeAdjustmentEntity,
  FixedIncomeData,
  FixedIncomeRateEntity,
  FixedIncomeRateWrite,
} from '@investment/domain/entity/FixedIncomeEntity';
import { OperationEntity } from '@investment/domain/entity/OperationEntity';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { ValuationEntity } from '@investment/domain/entity/ValuationEntity';
import { InvestmentAssetClass, InvestmentAssetStatus } from '@investment/domain/enum';
import {
  AssetLookup,
  CreateAssetRepositoryParams,
  CreateFixedIncomeTitleRepositoryParams,
  IInvestmentRepository,
  OperationAccount,
  SaveFixedIncomeTermsRepositoryParams,
  UpdateAssetRepositoryParams,
  UpsertValuationRepositoryParams,
  WriteConversionRepositoryParams,
  WriteEventRepositoryParams,
  WriteOperationRepositoryParams,
} from '@investment/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

@Injectable()
export class InvestmentRepository implements IInvestmentRepository {
  constructor(
    @Inject('IInvestmentDatasource')
    private readonly datasource: IInvestmentDatasource,
  ) {}

  async createAsset(params: CreateAssetRepositoryParams): Promise<AssetEntity> {
    const row = await this.datasource.createAsset({
      asset_class: params.assetClass,
      currency: params.currency,
      name: params.name,
      owner: params.owner,
      owner_id: params.ownerId,
      score: params.score,
      sector: params.sector,
      sector_source: params.sectorSource,
      ticker: params.ticker,
      valuation: params.initialValuation
        ? {
            date: InvestmentMapper.fromCalendarDate(params.initialValuation.date),
            unit_price: params.initialValuation.unitPrice.toFixed8(),
          }
        : undefined,
    });

    return InvestmentMapper.toAsset(row);
  }

  async createFixedIncomeRate(assetId: string, rate: FixedIncomeRateWrite): Promise<void> {
    await this.datasource.createFixedIncomeRate(assetId, rate);
  }

  async createFixedIncomeTitle(
    params: CreateFixedIncomeTitleRepositoryParams,
  ): Promise<{ assetId: string; operationId: string }> {
    return this.datasource.createFixedIncomeTitle({
      asset: {
        asset_class: params.asset.assetClass,
        currency: params.asset.currency,
        name: params.asset.name,
        owner: params.asset.owner,
        owner_id: params.asset.ownerId,
        ticker: params.asset.ticker,
      },
      contribution: toWriteParams(params.contribution),
      rate: params.rate,
      terms: params.terms,
    });
  }

  async deleteAsset(id: string): Promise<void> {
    await this.datasource.deleteAsset(id);
  }

  async deleteAssetsByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<number> {
    return this.datasource.deleteAssetsByOwner(access.owner, access.ownerId);
  }

  async deleteConversion(id: string): Promise<void> {
    await this.datasource.deleteConversion(id);
  }

  async deleteFixedIncomeAdjustment(assetId: string, id: string): Promise<void> {
    await this.datasource.deleteFixedIncomeAdjustment(assetId, id);
  }

  async deleteFixedIncomeRate(assetId: string, id: string): Promise<void> {
    await this.datasource.deleteFixedIncomeRate(assetId, id);
  }

  async deleteOperation(id: string): Promise<void> {
    await this.datasource.deleteOperation(id);
  }

  async deleteValuation(id: string): Promise<void> {
    await this.datasource.deleteValuation(id);
  }

  async existsByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<boolean> {
    return this.datasource.existsByOwner(access.owner, access.ownerId);
  }

  async findAccountForOperation(id: string): Promise<OperationAccount | undefined> {
    const row = await this.datasource.findAccountById(id);

    return row
      ? {
          archived: row.status === 'ARCHIVED',
          currency: row.currency,
          id: row.id,
          owner: OwnerType[row.owner],
          ownerId: row.owner_id,
        }
      : undefined;
  }

  async findAssetById(id: string): Promise<AssetDetail | undefined> {
    const asset = await this.datasource.findAssetById(id);

    if (!asset) {
      return undefined;
    }

    const [operations, valuations] = await Promise.all([
      this.datasource.findOperationsByAssetIds([id]),
      this.datasource.findValuationsByAssetId(id),
    ]);

    return {
      ...InvestmentMapper.toAsset(asset),
      operations: operations.map((row) => InvestmentMapper.toOperation(row)),
      valuations: valuations.map((row) => InvestmentMapper.toValuation(row)),
    };
  }

  async findAssetByTicker(
    owner: OwnerType,
    ownerId: string,
    ticker: string,
  ): Promise<AssetEntity | undefined> {
    const row = await this.datasource.findAssetByTicker(owner, ownerId, ticker);

    return row ? InvestmentMapper.toAsset(row) : undefined;
  }

  async findAssetLookups(ids: string[]): Promise<AssetLookup[]> {
    if (ids.length === 0) {
      return [];
    }

    const rows = await this.datasource.findAssetsByIds(ids);

    return rows.map((row) => ({
      assetClass: InvestmentAssetClass[row.asset_class],
      id: row.id,
      name: row.name,
      ticker: row.ticker,
    }));
  }

  async findAssetRowsByIds(ids: string[]): Promise<AssetListRow[]> {
    if (ids.length === 0) {
      return [];
    }

    return this.withOperations(await this.datasource.findAssetRowsByIds(ids));
  }

  async findAssetsByOwners(
    owners: OwnerAccess[],
    status: InvestmentAssetStatus,
  ): Promise<AssetListRow[]> {
    if (owners.length === 0) {
      return [];
    }

    return this.withOperations(await this.datasource.findAssets(owners, status));
  }

  async findAssetsWithoutSector(): Promise<
    { assetClass: InvestmentAssetClass; id: string; ticker: string }[]
  > {
    const rows = await this.datasource.findAssetsWithoutSector();

    return rows.flatMap((row) =>
      row.ticker
        ? [{ assetClass: InvestmentAssetClass[row.asset_class], id: row.id, ticker: row.ticker }]
        : [],
    );
  }

  async findConversionById(id: string): Promise<ConversionDetail | undefined> {
    const row = await this.datasource.findConversionById(id);

    return row ? InvestmentMapper.toConversion(row) : undefined;
  }

  async findConversionsByAssetIds(assetIds: string[]): Promise<ConversionDetail[]> {
    if (assetIds.length === 0) {
      return [];
    }

    const rows = await this.datasource.findConversionsByAssetIds(assetIds);

    return rows.map((row) => InvestmentMapper.toConversion(row));
  }

  async findFixedIncomeAdjustmentById(
    id: string,
  ): Promise<FixedIncomeAdjustmentEntity | undefined> {
    const row = await this.datasource.findFixedIncomeAdjustmentById(id);

    return row ? InvestmentMapper.toAdjustment(row) : undefined;
  }

  async findFixedIncomeByAssetIds(assetIds: string[]): Promise<Map<string, FixedIncomeData>> {
    const result = new Map<string, FixedIncomeData>();

    if (assetIds.length === 0) {
      return result;
    }

    const rows = await this.datasource.findFixedIncomeByAssetIds(assetIds);

    for (const terms of rows.terms) {
      result.set(terms.asset_id, {
        adjustments: rows.adjustments
          .filter((row) => row.asset_id === terms.asset_id)
          .map((row) => InvestmentMapper.toAdjustment(row)),
        rates: rows.rates
          .filter((row) => row.asset_id === terms.asset_id)
          .map((row) => InvestmentMapper.toRate(row)),
        terms: InvestmentMapper.toTerms(terms),
      });
    }

    return result;
  }

  async findFixedIncomeRateById(id: string): Promise<FixedIncomeRateEntity | undefined> {
    const row = await this.datasource.findFixedIncomeRateById(id);

    return row ? InvestmentMapper.toRate(row) : undefined;
  }

  async findOperationById(id: string): Promise<OperationEntity | undefined> {
    const row = await this.datasource.findOperationById(id);

    return row ? InvestmentMapper.toOperation(row) : undefined;
  }

  async findOperationByTransactionId(
    transactionId: string,
  ): Promise<{ assetId: string; operationId: string } | undefined> {
    const row = await this.datasource.findOperationByTransactionId(transactionId);

    return row ? { assetId: row.asset_id, operationId: row.id } : undefined;
  }

  async findValuationById(id: string): Promise<undefined | ValuationEntity> {
    const row = await this.datasource.findValuationById(id);

    return row ? InvestmentMapper.toValuation(row) : undefined;
  }

  async findValuationsByAssets(assetIds: string[]): Promise<Map<string, ValuationEntity[]>> {
    const rows = await this.datasource.findValuationsByAssetIds(assetIds);
    const byAsset = new Map<string, ValuationEntity[]>(assetIds.map((id) => [id, []]));

    for (const row of rows) {
      byAsset.get(row.asset_id)?.push(InvestmentMapper.toValuation(row));
    }

    return byAsset;
  }

  async saveFixedIncomeTerms(params: SaveFixedIncomeTermsRepositoryParams): Promise<void> {
    await this.datasource.saveFixedIncomeTerms(params);
  }

  async updateAsset(params: UpdateAssetRepositoryParams): Promise<AssetEntity> {
    const row = await this.datasource.updateAsset({
      archived_at: params.archivedAt,
      asset_class: params.assetClass,
      currency: params.currency,
      id: params.id,
      name: params.name,
      owner: params.owner,
      owner_id: params.ownerId,
      score: params.score,
      sector: params.sector,
      sector_source: params.sectorSource,
      status: params.status,
      ticker: params.ticker,
    });

    return InvestmentMapper.toAsset(row);
  }

  async updateFixedIncomeRate(
    assetId: string,
    id: string,
    rate: FixedIncomeRateWrite,
  ): Promise<void> {
    await this.datasource.updateFixedIncomeRate(assetId, id, rate);
  }

  async upsertFixedIncomeAdjustment(
    assetId: string,
    date: string,
    grossAmount: number,
  ): Promise<void> {
    await this.datasource.upsertFixedIncomeAdjustment(assetId, date, grossAmount);
  }

  async upsertValuation(params: UpsertValuationRepositoryParams): Promise<ValuationEntity> {
    const row = await this.datasource.upsertValuation(
      params.assetId,
      InvestmentMapper.fromCalendarDate(params.date),
      params.unitPrice.toFixed8(),
    );

    return InvestmentMapper.toValuation(row);
  }

  private async withOperations(assets: InvestmentAsset[]): Promise<AssetListRow[]> {
    if (assets.length === 0) {
      return [];
    }

    const ids = assets.map((asset) => asset.id);
    const [operations, valuations] = await Promise.all([
      this.datasource.findOperationsByAssetIds(ids),
      this.datasource.findLatestValuations(ids),
    ]);

    return assets.map((asset) => ({
      ...InvestmentMapper.toAsset(asset),
      latestValuation: toLatest(valuations.find((row) => row.asset_id === asset.id)),
      operations: operations
        .filter((row) => row.asset_id === asset.id)
        .map((row) => InvestmentMapper.toOperation(row)),
    }));
  }

  async writeConversion(params: WriteConversionRepositoryParams): Promise<string> {
    return this.datasource.writeConversion({
      account_id: params.accountId,
      asset_label: params.assetLabel,
      cash_amount: params.cashAmount,
      cash_reference_unit_value: params.cashReferenceUnitValue?.toFixed8() ?? null,
      conversion_id: params.conversionId,
      currency: params.currency,
      date: InvestmentMapper.fromCalendarDate(params.date),
      destination:
        'assetId' in params.destination
          ? { asset_id: params.destination.assetId }
          : {
              new_asset: {
                asset_class: params.destination.newAsset.assetClass,
                currency: params.destination.newAsset.currency,
                name: params.destination.newAsset.name,
                owner: params.destination.newAsset.owner,
                owner_id: params.destination.newAsset.ownerId,
                ticker: params.destination.newAsset.ticker,
              },
            },
      from_asset_id: params.fromAssetId,
      generate_transaction: params.generateTransaction,
      ratio_from: params.ratioFrom.toFixed8(),
      ratio_to: params.ratioTo.toFixed8(),
    });
  }

  async writeEvent(params: WriteEventRepositoryParams): Promise<string> {
    return this.datasource.writeEvent({
      asset_id: params.assetId,
      bonus_percent: params.bonusPercent?.toFixed8() ?? null,
      bonus_unit_cost: params.bonusUnitCost?.toFixed8() ?? null,
      date: InvestmentMapper.fromCalendarDate(params.date),
      decided_by: params.decidedBy,
      event_suggestion_id: params.eventSuggestionId,
      operation_id: params.operationId,
      ratio_from: params.ratioFrom?.toFixed8() ?? null,
      ratio_to: params.ratioTo?.toFixed8() ?? null,
      type: params.type,
    });
  }

  async writeOperation(params: WriteOperationRepositoryParams): Promise<string> {
    return this.datasource.writeOperation(toWriteParams(params));
  }
}

function toLatest(
  row: Parameters<typeof InvestmentMapper.toValuation>[0] | undefined,
): null | ValuationEntity {
  return row ? InvestmentMapper.toValuation(row) : null;
}
function toWriteParams(
  params: { assetId?: string } & Omit<WriteOperationRepositoryParams, 'assetId'>,
): WriteOperationDatasourceParams {
  return {
    account_id: params.accountId,
    asset_id: params.assetId ?? '',
    asset_label: params.assetLabel,
    currency: params.currency,
    date: InvestmentMapper.fromCalendarDate(params.date),
    fees: params.fees,
    fees_total: params.feesTotal,
    fraction_of_operation_id: params.fractionOfOperationId,
    fx_rate: params.fxRate,
    generate_transaction: params.generateTransaction,
    gross: params.gross,
    net_amount: params.netAmount,
    operation_id: params.operationId,
    quantity: params.quantity.toFixed8(),
    redemption_kind: params.redemptionKind,
    total: params.total,
    type: params.type,
    unit_price: params.unitPrice.toFixed8(),
  };
}
