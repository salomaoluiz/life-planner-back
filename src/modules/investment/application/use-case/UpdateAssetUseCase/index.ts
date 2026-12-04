import {
  ConflictException,
  ForbiddenException,
  Inject,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { UpdateAssetInput, UpdateAssetSchema } from '@investment/application/dto/UpdateAsset';
import { AnalysisGroupSync } from '@investment/application/service/AnalysisGroupSync';
import { AssetView, detailToListRow, toAssetView } from '@investment/application/service/AssetView';
import { ensureOwnerWritable } from '@investment/application/service/OwnerWritable';
import { QuoteContextLoader } from '@investment/application/service/QuoteContext';
import { ReviewAgendaSync } from '@investment/application/service/ReviewAgendaSync';
import { TickerValidator } from '@investment/application/service/TickerValidator';
import { todayInSaoPaulo } from '@investment/application/service/Today';
import { TICKER_EXISTS_MESSAGE } from '@investment/application/use-case/CreateAssetUseCase';
import { hasOwnerAccess } from '@investment/domain/entity/OwnerAccess';
import {
  InvestmentAssetClass,
  InvestmentAssetStatus,
  TICKER_REQUIRED_CLASSES,
} from '@investment/domain/enum';
import { IInvestmentRepository } from '@investment/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { validate } from '@shared/infra/validation';

const B3_CLASSES = [InvestmentAssetClass.BR_STOCK, InvestmentAssetClass.BR_REIT];

export const CLASS_LOCKED_MESSAGE = "Class and currency can't change after the first operation";

export class UpdateAssetUseCase implements UseCaseWithParams<UpdateAssetInput, AssetView> {
  constructor(
    @Inject('IInvestmentRepository')
    private readonly repository: IInvestmentRepository,
    private readonly quotes: QuoteContextLoader,
    private readonly tickers: TickerValidator,
    private readonly agenda: ReviewAgendaSync,
    private readonly groups: AnalysisGroupSync,
  ) {}

  async execute(params: UpdateAssetInput): Promise<AssetView> {
    const input = validate(UpdateAssetSchema, params);
    const asset = await this.repository.findAssetById(input.id);

    // 404 first (never confirm another owner's ids), then 403 for the destination owner.
    if (!asset || !hasOwnerAccess(input.accessibleOwners, asset)) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, asset);

    if (
      input.status === InvestmentAssetStatus.ACTIVE &&
      asset.status === InvestmentAssetStatus.ARCHIVED
    ) {
      await this.assertNotConverted(asset.id);
    }

    const target =
      input.owner !== undefined && input.ownerId !== undefined
        ? { owner: input.owner, ownerId: input.ownerId }
        : { owner: asset.owner, ownerId: asset.ownerId };

    if (!hasOwnerAccess(input.accessibleOwners, target)) {
      throw new ForbiddenException('Owner not accessible');
    }

    ensureOwnerWritable(input.accessibleOwners, target);

    const assetClass = input.assetClass ?? asset.assetClass;
    const classChanged = input.assetClass !== undefined && input.assetClass !== asset.assetClass;
    const currencyChanged = input.currency !== undefined && input.currency !== asset.currency;

    // Spec 111 rule 8: Ações and FIIs share the market and the currency, so they swap even with operations; the
    // ticker is checked against the new class below (rule 9).
    const swapsB3Class =
      classChanged &&
      B3_CLASSES.includes(asset.assetClass) &&
      B3_CLASSES.includes(assetClass) &&
      asset.currency === 'BRL';

    if (((classChanged && !swapsB3Class) || currencyChanged) && asset.operations.length > 0) {
      throw new UnprocessableEntityException(CLASS_LOCKED_MESSAGE);
    }

    const ticker = input.ticker === undefined ? asset.ticker : input.ticker;

    if (TICKER_REQUIRED_CLASSES.includes(assetClass) && !ticker) {
      throw new ValidationError([
        { code: 'custom', field: 'ticker', message: 'Ticker is required for this class' },
      ]);
    }

    const ownerChanged = target.owner !== asset.owner || target.ownerId !== asset.ownerId;

    if (ticker && (ownerChanged || ticker !== asset.ticker)) {
      const existing = await this.repository.findAssetByTicker(
        target.owner,
        target.ownerId,
        ticker,
      );

      if (existing && existing.id !== asset.id) {
        throw new ConflictException(TICKER_EXISTS_MESSAGE);
      }
    }

    if (ticker !== asset.ticker || assetClass !== asset.assetClass) {
      await this.tickers.validate(assetClass, ticker);
    }

    const updated = await this.repository.updateAsset({
      archivedAt: archivedAtFor(input.status, asset.status),
      assetClass: input.assetClass,
      currency: input.currency,
      id: asset.id,
      name: input.name,
      owner: input.owner,
      ownerId: input.ownerId,
      score: input.score,
      status: input.status,
      ticker: input.ticker,
    });
    // Spec 142 FR 10: a class (or owner) change drops the groups that no longer fit and adds the new defaults.
    if (classChanged || ownerChanged) {
      await this.groups.onChanged({
        assetClass,
        id: asset.id,
        owner: target.owner,
        ownerId: target.ownerId,
      });
    }
    // Spec 141 FR 11-12: archiving, reactivating or moving an asset updates the agenda of the owners involved.
    if (input.status !== undefined || ownerChanged) {
      const day = todayInSaoPaulo();

      await this.agenda.reconcile(target, day);

      if (ownerChanged) {
        await this.agenda.reconcile({ owner: asset.owner, ownerId: asset.ownerId }, day);
      }
    }

    const detail = await this.repository.findAssetById(asset.id);

    const row = detailToListRow(detail ?? { ...updated, operations: [], valuations: [] });

    return toAssetView(row, await this.quotes.load([row]));
  }

  // Spec 112 FR 21: an origin stays archived while its conversion exists.
  private async assertNotConverted(assetId: string): Promise<void> {
    const conversions = await this.repository.findConversionsByAssetIds([assetId]);
    const converted = conversions.find((conversion) => conversion.fromAssetId === assetId);

    if (converted) {
      throw new UnprocessableEntityException(
        `This asset was converted into ${converted.toTicker ?? 'another asset'}. Delete the conversion to reactivate it.`,
      );
    }
  }
}

// Archiving stamps the day once; reactivating clears it; other edits leave it alone.
function archivedAtFor(
  next: InvestmentAssetStatus | undefined,
  current: InvestmentAssetStatus,
): Date | null | undefined {
  if (next === InvestmentAssetStatus.ARCHIVED && current !== InvestmentAssetStatus.ARCHIVED) {
    return new Date();
  }

  return next === InvestmentAssetStatus.ACTIVE ? null : undefined;
}
