import { Injectable } from '@nestjs/common';

import { InvestmentAssetReview, InvestmentReviewSettings, OwnerType, Prisma } from '@db/client';
import { toOwnerWhere } from '@investment/data/datasource/mapper/OwnerWhere';
import {
  AgendaRow,
  DueRow,
  IReviewDatasource,
  IReviewUnitDatasource,
  NewReviewRow,
} from '@investment/data/repository/datasource/IReviewDatasource';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { Database } from '@shared/infra/db/Database';

const AGENDA_SELECT = {
  asset_class: true,
  entered_agenda_on: true,
  id: true,
  name: true,
  next_review_on: true,
  owner: true,
  owner_id: true,
  postponed_at: true,
  postponed_from_on: true,
  ticker: true,
} as const;

async function readAgenda(
  client: Prisma.TransactionClient,
  where: Prisma.InvestmentAssetWhereInput,
): Promise<AgendaRow[]> {
  const assets = await client.investmentAsset.findMany({
    orderBy: { id: 'asc' },
    select: AGENDA_SELECT,
    where: { ...where, status: 'ACTIVE' },
  });

  if (assets.length === 0) {
    return [];
  }

  const last = await client.investmentAssetReview.groupBy({
    _max: { reviewed_on: true },
    by: ['asset_id'],
    where: { asset_id: { in: assets.map((asset) => asset.id) } },
  });
  const lastByAsset = new Map(last.map((row) => [row.asset_id, row._max.reviewed_on]));

  return assets.map((asset) => ({
    assetClass: asset.asset_class,
    assetId: asset.id,
    enteredAgendaOn: asset.entered_agenda_on,
    lastReviewedOn: lastByAsset.get(asset.id) ?? null,
    name: asset.name,
    nextReviewOn: asset.next_review_on,
    owner: asset.owner,
    ownerId: asset.owner_id,
    postponedAt: asset.postponed_at,
    postponedFromOn: asset.postponed_from_on,
    ticker: asset.ticker,
  }));
}
function unitOf(
  tx: Prisma.TransactionClient,
  owner: OwnerType,
  ownerId: string,
): IReviewUnitDatasource {
  const where = { owner, owner_id: ownerId };

  return {
    agenda: async () => readAgenda(tx, where),
    clearInactive: async () => {
      await tx.investmentAsset.updateMany({
        data: { next_review_on: null, postponed_at: null, postponed_from_on: null },
        where: { ...where, next_review_on: { not: null }, status: { not: 'ACTIVE' } },
      });
    },
    insertReview: async ({ answers, ...row }: NewReviewRow) =>
      tx.investmentAssetReview.create({
        data: {
          ...row,
          ...(answers && answers.length > 0 ? { answers: { createMany: { data: answers } } } : {}),
        },
      }),
    saveSettings: async (enabled, windowMonths) =>
      tx.investmentReviewSettings.upsert({
        create: { ...where, enabled, window_months: windowMonths },
        update: { enabled, window_months: windowMonths },
        where: { owner_owner_id: where },
      }),
    setDates: async (dates) => {
      for (const date of dates) {
        await tx.investmentAsset.update({
          data: {
            entered_agenda_on: date.enteredAgendaOn,
            next_review_on: date.nextReviewOn,
            postponed_at: date.postponedAt,
            postponed_from_on: date.postponedFromOn,
          },
          where: { id: date.assetId },
        });
      }
    },
    setScore: async (assetId, score) => {
      await tx.investmentAsset.update({ data: { score }, where: { id: assetId } });
    },
    settings: async () =>
      tx.investmentReviewSettings.findUnique({ where: { owner_owner_id: where } }),
  };
}

@Injectable()
export class ReviewDatasource implements IReviewDatasource {
  constructor(private readonly db: Database) {}

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<void> {
    await this.db.client.investmentReviewSettings.deleteMany({
      where: { owner, owner_id: ownerId },
    });
  }

  async findAgenda(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<AgendaRow[]> {
    if (owners.length === 0) {
      return [];
    }

    return readAgenda(this.db.client, toOwnerWhere(owners));
  }

  async findDue(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[], date: Date): Promise<DueRow[]> {
    if (owners.length === 0) {
      return [];
    }

    const rows = await this.db.client.investmentAsset.findMany({
      orderBy: [{ next_review_on: 'asc' }, { id: 'asc' }],
      select: AGENDA_SELECT,
      where: { ...toOwnerWhere(owners), next_review_on: { lte: date }, status: 'ACTIVE' },
    });

    return rows.flatMap((row) =>
      row.next_review_on
        ? [
            {
              assetId: row.id,
              name: row.name,
              nextReviewOn: row.next_review_on,
              owner: row.owner,
              ownerId: row.owner_id,
              ticker: row.ticker,
            },
          ]
        : [],
    );
  }

  async findLastReview(assetId: string): Promise<InvestmentAssetReview | null> {
    return this.db.client.investmentAssetReview.findFirst({
      orderBy: [{ reviewed_on: 'desc' }, { id: 'desc' }],
      where: { asset_id: assetId },
    });
  }

  async findReviews(
    assetId: string,
    after: { id: string; reviewedOn: Date } | undefined,
    limit: number,
  ): Promise<InvestmentAssetReview[]> {
    return this.db.client.investmentAssetReview.findMany({
      orderBy: [{ reviewed_on: 'desc' }, { id: 'desc' }],
      take: limit,
      where: {
        asset_id: assetId,
        ...(after
          ? {
              OR: [
                { reviewed_on: { lt: after.reviewedOn } },
                { id: { lt: after.id }, reviewed_on: after.reviewedOn },
              ],
            }
          : {}),
      },
    });
  }

  async findSettings(owner: OwnerType, ownerId: string): Promise<InvestmentReviewSettings | null> {
    return this.db.client.investmentReviewSettings.findUnique({
      where: { owner_owner_id: { owner, owner_id: ownerId } },
    });
  }

  async findSettingsByOwners(
    owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[],
  ): Promise<InvestmentReviewSettings[]> {
    if (owners.length === 0) {
      return [];
    }

    return this.db.client.investmentReviewSettings.findMany({ where: toOwnerWhere(owners) });
  }

  // FR 14: the owner's settings row is created (no-op when it exists) and locked FOR UPDATE, so two writers of the
  // same owner run one after the other and can never draw the same day.
  async withLock<T>(
    owner: OwnerType,
    ownerId: string,
    work: (unit: IReviewUnitDatasource) => Promise<T>,
  ): Promise<T> {
    return this.db.client.$transaction(async (tx) => {
      await tx.investmentReviewSettings.upsert({
        create: { owner, owner_id: ownerId },
        update: {},
        where: { owner_owner_id: { owner, owner_id: ownerId } },
      });
      await tx.$queryRaw`SELECT "id" FROM "investment_review_settings" WHERE "owner" = ${owner}::"OwnerType" AND "owner_id" = ${ownerId} FOR UPDATE`;

      return work(unitOf(tx, owner, ownerId));
    });
  }
}
