import {
  day,
  INVESTMENT,
  names,
  ownerRef,
  SnapshotReader,
} from '@activity/data/datasource/ActivitySnapshotDatasource/helpers';
import { ActivitySnapshot } from '@activity/domain/entity/ActivitySnapshot';
import { ActivityEntityType, ActivityModule } from '@activity/domain/enum';
import { PrismaClient } from '@db/client';

async function asset(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.investmentAsset.findUnique({ where: { id } });

  if (!row) {
    return null;
  }

  return {
    currency: row.currency,
    entityId: row.id,
    entityType: ActivityEntityType.ASSET,
    fields: {
      archived: row.status !== 'ACTIVE',
      assetClass: row.asset_class,
      name: row.name,
      sector: row.sector,
      sectorSource: row.sector_source,
      ticker: row.ticker,
    },
    label: row.ticker ?? row.name,
    modules: INVESTMENT,
    owners: [await ownerRef(client, row.owner, row.owner_id)],
  };
}
async function operation(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.investmentOperation.findUnique({
    include: { account: true, asset: true },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  const total = row.total ?? row.net_amount ?? undefined;

  return {
    amountCents: operationAmount(row.type, total),
    bookingDate: day(row.date),
    currency: row.asset.currency,
    entityId: row.id,
    entityType: ActivityEntityType.OPERATION,
    extra: {
      assetId: row.asset_id,
      operationType: row.type,
      quantity: row.quantity?.toString(),
      unitPrice: row.unit_price?.toString(),
    },
    fields: {
      account: row.account?.name ?? null,
      date: day(row.date),
      fees: row.fees_total,
      generateTransaction: row.generate_transaction,
      quantity: row.quantity?.toString() ?? null,
      type: row.type,
      unitPrice: row.unit_price?.toString() ?? null,
    },
    label: row.asset.ticker ?? row.asset.name,
    modules: row.transaction_id ? [ActivityModule.INVESTMENT, ActivityModule.FINANCE] : INVESTMENT,
    owners: [await ownerRef(client, row.asset.owner, row.asset.owner_id)],
    sources: names(row.account?.name, row.asset.name),
  };
}
function operationAmount(type: string, total: number | undefined): number | undefined {
  if (total === undefined) {
    return undefined;
  }

  return type === 'BUY' ? -total : total;
}
async function valuation(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  // `assetId:YYYY-MM-DD` finds the valuation of an asset on a date (the PUT route carries both, not the row id).
  const [assetId, date] = id.split(':');
  const include = { asset: true };
  const row = date
    ? await client.investmentValuation.findFirst({
        include,
        relationLoadStrategy: 'join',
        where: { asset_id: assetId, date: new Date(`${date}T00:00:00.000Z`) },
      })
    : await client.investmentValuation.findUnique({
        include,
        relationLoadStrategy: 'join',
        where: { id },
      });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.date),
    currency: row.asset.currency,
    entityId: row.id,
    entityType: ActivityEntityType.VALUATION,
    extra: { assetId: row.asset_id, unitPrice: row.unit_price.toString() },
    fields: { date: day(row.date), unitPrice: row.unit_price.toString() },
    label: row.asset.ticker ?? row.asset.name,
    modules: INVESTMENT,
    owners: [await ownerRef(client, row.asset.owner, row.asset.owner_id)],
    sources: [row.asset.name],
  };
}

// Terms, rates and adjustments of a fixed-income title are one history item per asset (the terms row is keyed by it).
async function conversion(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.investmentConversion.findUnique({
    include: { from: true, to: true },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  const owners = [
    await ownerRef(client, row.from.owner, row.from.owner_id),
    ...(row.to.owner_id === row.from.owner_id
      ? []
      : [await ownerRef(client, row.to.owner, row.to.owner_id)]),
  ];

  return {
    amountCents: row.cash_amount ?? undefined,
    bookingDate: day(row.date),
    currency: row.from.currency,
    entityId: row.id,
    entityType: ActivityEntityType.CONVERSION,
    extra: { assetId: row.from_asset_id },
    fields: {
      cashAmount: row.cash_amount,
      date: day(row.date),
      ratioFrom: row.ratio_from.toString(),
      ratioTo: row.ratio_to.toString(),
      to: row.to.ticker ?? row.to.name,
    },
    label: `${row.from.ticker ?? row.from.name} → ${row.to.ticker ?? row.to.name}`,
    modules: INVESTMENT,
    owners,
    sources: [row.from.name, row.to.name],
  };
}
async function fixedIncomeTerms(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  // `rate:<id>` / `adjustment:<id>` find the title of that rate or adjustment (their routes carry only their id).
  const assetId = await titleOf(client, id);
  const row = await client.investmentFixedIncomeTerms.findUnique({
    include: { asset: true },
    relationLoadStrategy: 'join',
    where: { asset_id: assetId },
  });

  if (!row) {
    return null;
  }

  const [rates, adjustments] = await Promise.all([
    client.investmentFixedIncomeRate.findMany({
      orderBy: { start_date: 'asc' },
      where: { asset_id: assetId },
    }),
    client.investmentFixedIncomeAdjustment.findMany({
      orderBy: { date: 'asc' },
      where: { asset_id: assetId },
    }),
  ]);

  return {
    currency: row.asset.currency,
    entityId: row.asset_id,
    entityType: ActivityEntityType.FIXED_INCOME_TERMS,
    fields: {
      adjustments: adjustments.map((entry) => `${day(entry.date)}:${entry.gross_amount}`),
      liquidity: row.liquidity,
      liquidityDate: day(row.liquidity_date),
      maturityDate: day(row.maturity_date),
      product: row.product,
      rates: rates.map((rate) => `${day(rate.start_date)}:${rate.effective_rate.toString()}`),
      taxExempt: row.tax_exempt,
    },
    label: row.asset.name,
    modules: INVESTMENT,
    owners: [await ownerRef(client, row.asset.owner, row.asset.owner_id)],
  };
}
async function income(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.investmentIncome.findUnique({
    include: { asset: true },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    amountCents: row.net_amount,
    bookingDate: day(row.payment_date),
    currency: row.currency,
    entityId: row.id,
    entityType: ActivityEntityType.INCOME,
    extra: { assetId: row.asset_id, incomeType: row.type },
    fields: {
      amountCents: row.net_amount,
      exDate: day(row.ex_date),
      notes: row.notes,
      paymentDate: day(row.payment_date),
      quantity: row.quantity?.toString() ?? null,
      received: row.received,
      type: row.type,
    },
    label: row.asset.ticker ?? row.asset.name,
    modules: row.transaction_id ? [ActivityModule.INVESTMENT, ActivityModule.FINANCE] : INVESTMENT,
    owners: [await ownerRef(client, row.asset.owner, row.asset.owner_id)],
    refs: { seriesId: row.series_id },
    sources: [row.asset.name],
  };
}
async function incomeSeries(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.investmentIncomeSeries.findUnique({
    include: { asset: true },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.first_payment_date),
    currency: row.currency,
    entityId: row.id,
    entityType: ActivityEntityType.INCOME_SERIES,
    extra: { assetId: row.asset_id, incomeType: row.type },
    fields: {
      amountPerUnit: row.amount_per_unit.toString(),
      endDate: day(row.end_date),
      firstPaymentDate: day(row.first_payment_date),
      frequencyInterval: row.frequency_interval,
      frequencyUnit: row.frequency_unit,
      notes: row.notes,
      type: row.type,
      withFinance: row.with_finance,
    },
    label: row.asset.ticker ?? row.asset.name,
    modules: row.with_finance ? [ActivityModule.INVESTMENT, ActivityModule.FINANCE] : INVESTMENT,
    owners: [await ownerRef(client, row.asset.owner, row.asset.owner_id)],
    sources: [row.asset.name],
  };
}
async function titleOf(client: PrismaClient, id: string): Promise<string> {
  if (id.startsWith('rate:')) {
    const rate = await client.investmentFixedIncomeRate.findUnique({ where: { id: id.slice(5) } });

    return rate?.asset_id ?? '';
  }

  if (id.startsWith('adjustment:')) {
    const entry = await client.investmentFixedIncomeAdjustment.findUnique({
      where: { id: id.slice(11) },
    });

    return entry?.asset_id ?? '';
  }

  return id;
}

// Spec 139: the id is the owner id; the entry exists while the owner has rows.
async function allocationSettings(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.investmentContributionSettings.findFirst({ where: { owner_id: id } });

  if (!row) {
    return null;
  }

  return {
    entityId: id,
    entityType: ActivityEntityType.ALLOCATION_SETTINGS,
    fields: {
      maxAssetPortfolioBp: row.max_asset_portfolio_bp,
      maxAssets: row.max_assets,
      minBlockCents: Number(row.min_block_cents),
    },
    label: 'Where to invest',
    modules: INVESTMENT,
    owners: [await ownerRef(client, row.owner, id)],
  };
}
async function allocationTargets(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const rows = await client.investmentAllocationTarget.findMany({
    orderBy: { asset_class: 'asc' },
    where: { owner_id: id },
  });
  const [first] = rows;

  if (!first) {
    return null;
  }

  return {
    entityId: id,
    entityType: ActivityEntityType.ALLOCATION_TARGETS,
    fields: Object.fromEntries(
      rows.flatMap((row) => [
        [row.asset_class, row.target_bp],
        [`${row.asset_class}MaxAssetInClassBp`, row.max_asset_in_class_bp],
      ]),
    ),
    label: 'Allocation targets',
    modules: INVESTMENT,
    owners: [await ownerRef(client, first.owner, id)],
  };
}

// Spec 141: a review is read by its own id; the entry names the asset.
async function review(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.investmentAssetReview.findUnique({
    include: { asset: true },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.reviewed_on),
    entityId: row.id,
    entityType: ActivityEntityType.INVESTMENT_REVIEW,
    extra: { assetId: row.asset_id },
    fields: { hasNote: row.note !== null, score: row.score },
    label: row.asset.ticker ?? row.asset.name,
    modules: INVESTMENT,
    owners: [await ownerRef(client, row.asset.owner, row.asset.owner_id)],
  };
}
// Spec 141: the id is the owner id; the entry exists while the owner has a settings row.
async function reviewSettings(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.investmentReviewSettings.findFirst({ where: { owner_id: id } });

  if (!row) {
    return null;
  }

  return {
    entityId: id,
    entityType: ActivityEntityType.INVESTMENT_REVIEW_SETTINGS,
    fields: { enabled: row.enabled, windowMonths: row.window_months },
    label: 'Reviews',
    modules: INVESTMENT,
    owners: [await ownerRef(client, row.owner, id)],
  };
}

// Spec 142: the group is read by its own id; question texts are personal, so only counts are recorded.
async function analysisGroup(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.investmentAnalysisGroup.findUnique({
    include: { classes: true, questions: { where: { archived_at: null } } },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    entityId: row.id,
    entityType: ActivityEntityType.INVESTMENT_ANALYSIS_GROUP,
    fields: {
      archived: row.archived_at !== null,
      classes: row.classes.map((item) => item.asset_class).sort(),
      kind: row.kind,
      name: row.name,
      questions: row.questions.length,
      weight: row.weight,
    },
    label: row.name,
    modules: INVESTMENT,
    owners: [await ownerRef(client, row.owner, row.owner_id)],
  };
}
// Spec 142: the id is the asset id; the entry counts the groups linked to it.
async function assetAnalysisGroups(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.investmentAsset.findUnique({
    include: { analysis_groups: true },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    entityId: row.id,
    entityType: ActivityEntityType.INVESTMENT_ASSET_ANALYSIS_GROUPS,
    extra: { assetId: row.id },
    fields: { groups: row.analysis_groups.length },
    label: row.ticker ?? row.name,
    modules: INVESTMENT,
    owners: [await ownerRef(client, row.owner, row.owner_id)],
  };
}

export const INVESTMENT_SNAPSHOTS: Partial<Record<ActivityEntityType, SnapshotReader>> = {
  [ActivityEntityType.ALLOCATION_SETTINGS]: allocationSettings,
  [ActivityEntityType.ALLOCATION_TARGETS]: allocationTargets,
  [ActivityEntityType.ASSET]: asset,
  [ActivityEntityType.CONVERSION]: conversion,
  [ActivityEntityType.FIXED_INCOME_TERMS]: fixedIncomeTerms,
  [ActivityEntityType.INCOME]: income,
  [ActivityEntityType.INCOME_SERIES]: incomeSeries,
  [ActivityEntityType.INVESTMENT_ANALYSIS_GROUP]: analysisGroup,
  [ActivityEntityType.INVESTMENT_ASSET_ANALYSIS_GROUPS]: assetAnalysisGroups,
  [ActivityEntityType.INVESTMENT_REVIEW]: review,
  [ActivityEntityType.INVESTMENT_REVIEW_SETTINGS]: reviewSettings,
  [ActivityEntityType.OPERATION]: operation,
  [ActivityEntityType.VALUATION]: valuation,
};
