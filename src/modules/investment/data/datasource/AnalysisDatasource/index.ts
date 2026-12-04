import { ConflictException, Injectable } from '@nestjs/common';

import { AnalysisAnswer, InvestmentAssetClass, OwnerType, Prisma } from '@db/client';
import {
  AnalysisAnswerRow,
  AnalysisGroupRow,
  AssetRefRow,
  GROUP_INCLUDE,
  GroupDataRow,
  GroupPatchRow,
  IAnalysisDatasource,
  MatrixReviewRowData,
} from '@investment/data/repository/datasource/IAnalysisDatasource';
import { MATRIX_GROUP_NAME_IN_USE } from '@investment/domain/service/AnalysisGroupRules';
import { Database } from '@shared/infra/db/Database';

type Tx = Prisma.TransactionClient;

async function guardName<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictException({
        code: MATRIX_GROUP_NAME_IN_USE,
        message: 'A group with this name already exists',
      });
    }

    throw error;
  }
}
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2002'
  );
}
async function nextPosition(tx: Tx, owner: OwnerType, ownerId: string): Promise<number> {
  const last = await tx.investmentAnalysisGroup.aggregate({
    _max: { position: true },
    where: { owner, owner_id: ownerId },
  });

  return (last._max.position ?? -1) + 1;
}
// Links `groupIds` (all valid for the class) to every active asset of the owner in those classes.
function defaultClasses(classes: { asset_class: InvestmentAssetClass; is_default: boolean }[]) {
  return classes.filter((item) => item.is_default).map((item) => item.asset_class);
}
async function linkToExisting(
  tx: Tx,
  owner: OwnerType,
  ownerId: string,
  groupId: string,
  classes: InvestmentAssetClass[],
): Promise<void> {
  if (classes.length === 0) {
    return;
  }

  const assets = await tx.investmentAsset.findMany({
    select: { id: true },
    where: { asset_class: { in: classes }, owner, owner_id: ownerId, status: 'ACTIVE' },
  });

  await tx.investmentAssetAnalysisGroup.createMany({
    data: assets.map((asset) => ({ asset_id: asset.id, group_id: groupId })),
    skipDuplicates: true,
  });
}

@Injectable()
export class AnalysisDatasource implements IAnalysisDatasource {
  constructor(private readonly db: Database) {}

  async countMatrixReviews(assetId: string): Promise<number> {
    return this.db.client.investmentAssetReview.count({
      where: { asset_id: assetId, matrix_total: { gt: 0 } },
    });
  }

  async createGroups(
    owner: OwnerType,
    ownerId: string,
    groups: GroupDataRow[],
    applyDefaultsToExisting: boolean,
  ): Promise<AnalysisGroupRow[]> {
    return guardName(async () =>
      this.db.client.$transaction(async (tx) => {
        let position = await nextPosition(tx, owner, ownerId);
        const ids: string[] = [];

        for (const group of groups) {
          const created = await tx.investmentAnalysisGroup.create({
            data: {
              classes: { createMany: { data: group.classes } },
              kind: group.kind,
              name: group.name,
              owner,
              owner_id: ownerId,
              position,
              questions: {
                createMany: {
                  data: group.questions.map((question, index) => ({
                    hint: question.hint,
                    position: index,
                    text: question.text,
                  })),
                },
              },
              weight: group.weight,
            },
          });

          position += 1;
          ids.push(created.id);

          if (applyDefaultsToExisting) {
            await linkToExisting(tx, owner, ownerId, created.id, defaultClasses(group.classes));
          }
        }

        return tx.investmentAnalysisGroup.findMany({
          include: GROUP_INCLUDE,
          orderBy: { position: 'asc' },
          where: { id: { in: ids } },
        });
      }),
    );
  }

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<void> {
    await this.db.client.investmentAnalysisGroup.deleteMany({
      where: { owner, owner_id: ownerId },
    });
  }

  async findAnswers(reviewIds: string[]): Promise<AnalysisAnswerRow[]> {
    if (reviewIds.length === 0) {
      return [];
    }

    return this.db.client.investmentReviewAnswer.findMany({
      orderBy: [{ group_position: 'asc' }, { question_position: 'asc' }],
      where: { review_id: { in: reviewIds } },
    });
  }

  async findAssetGroups(assetId: string): Promise<AnalysisGroupRow[]> {
    return this.db.client.investmentAnalysisGroup.findMany({
      include: GROUP_INCLUDE,
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      where: { archived_at: null, asset_links: { some: { asset_id: assetId } } },
    });
  }

  async findGroupById(id: string): Promise<AnalysisGroupRow | null> {
    return this.db.client.investmentAnalysisGroup.findUnique({
      include: GROUP_INCLUDE,
      where: { id },
    });
  }

  async findGroups(
    owner: OwnerType,
    ownerId: string,
    includeArchived: boolean,
  ): Promise<AnalysisGroupRow[]> {
    return this.db.client.investmentAnalysisGroup.findMany({
      include: GROUP_INCLUDE,
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      where: { owner, owner_id: ownerId, ...(includeArchived ? {} : { archived_at: null }) },
    });
  }

  async findLatestAnswers(
    assetId: string,
    questionIds: string[],
  ): Promise<{ answer: AnalysisAnswer; question_id: string }[]> {
    if (questionIds.length === 0) {
      return [];
    }

    return this.db.client.$queryRaw<{ answer: AnalysisAnswer; question_id: string }[]>`
      SELECT DISTINCT ON (a."question_id") a."question_id", a."answer"
      FROM "investment_review_answers" a
      JOIN "investment_asset_reviews" r ON r."id" = a."review_id"
      WHERE r."asset_id" = ${assetId}
        AND a."answer" IS NOT NULL
        AND a."question_id" = ANY(${questionIds}::text[])
      ORDER BY a."question_id", r."reviewed_on" DESC, r."id" DESC`;
  }

  async findMatrixReviews(
    assetId: string,
    after: { id: string; reviewedOn: Date } | undefined,
    limit: number,
  ): Promise<MatrixReviewRowData[]> {
    return this.db.client.investmentAssetReview.findMany({
      orderBy: [{ reviewed_on: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        matrix_answered: true,
        matrix_failed: true,
        matrix_score: true,
        matrix_total: true,
        note: true,
        reviewed_by_name: true,
        reviewed_on: true,
      },
      take: limit,
      where: {
        asset_id: assetId,
        matrix_total: { gt: 0 },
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

  async replaceAssetGroups(assetId: string, groupIds: string[]): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      await tx.investmentAssetAnalysisGroup.deleteMany({
        where: { asset_id: assetId, group_id: { notIn: groupIds } },
      });
      await tx.investmentAssetAnalysisGroup.createMany({
        data: groupIds.map((groupId) => ({ asset_id: assetId, group_id: groupId })),
        skipDuplicates: true,
      });
    });
  }

  async setOrder(owner: OwnerType, ownerId: string, ids: string[]): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      for (const [position, id] of ids.entries()) {
        await tx.investmentAnalysisGroup.updateMany({
          data: { position },
          where: { id, owner, owner_id: ownerId },
        });
      }
    });
  }

  async syncAssetDefaults(asset: AssetRefRow, dropOthers: boolean): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      if (dropOthers) {
        await tx.investmentAssetAnalysisGroup.deleteMany({
          where: {
            asset_id: asset.id,
            group: {
              OR: [
                { classes: { none: { asset_class: asset.assetClass } } },
                { NOT: { owner: asset.owner, owner_id: asset.ownerId } },
              ],
            },
          },
        });
      }

      const defaults = await tx.investmentAnalysisGroup.findMany({
        select: { id: true },
        where: {
          archived_at: null,
          classes: { some: { asset_class: asset.assetClass, is_default: true } },
          owner: asset.owner,
          owner_id: asset.ownerId,
        },
      });

      await tx.investmentAssetAnalysisGroup.createMany({
        data: defaults.map((group) => ({ asset_id: asset.id, group_id: group.id })),
        skipDuplicates: true,
      });
    });
  }

  async updateGroup(
    id: string,
    patch: GroupPatchRow,
    applyDefaultToExisting: boolean,
  ): Promise<{ group: AnalysisGroupRow; removedFromAssets: number }> {
    return guardName(async () =>
      this.db.client.$transaction(async (tx) => {
        const current = await tx.investmentAnalysisGroup.findUniqueOrThrow({
          include: { classes: true },
          where: { id },
        });
        let removedFromAssets = 0;

        await tx.investmentAnalysisGroup.update({
          data: {
            ...(patch.archived === undefined
              ? {}
              : { archived_at: patch.archived ? new Date() : null }),
            ...(patch.kind === undefined ? {} : { kind: patch.kind }),
            ...(patch.name === undefined ? {} : { name: patch.name }),
            ...(patch.weight === undefined ? {} : { weight: patch.weight }),
          },
          where: { id },
        });

        if (patch.classes) {
          const wanted = new Set(patch.classes.map((item) => item.asset_class));
          const removed = current.classes
            .map((item) => item.asset_class)
            .filter((assetClass) => !wanted.has(assetClass));

          if (removed.length > 0) {
            removedFromAssets = (
              await tx.investmentAssetAnalysisGroup.deleteMany({
                where: { asset: { asset_class: { in: removed } }, group_id: id },
              })
            ).count;
          }

          await tx.investmentAnalysisGroupClass.deleteMany({ where: { group_id: id } });
          await tx.investmentAnalysisGroupClass.createMany({
            data: patch.classes.map((item) => ({ ...item, group_id: id })),
          });
        }

        if (patch.questions) {
          await this.writeQuestions(tx, id, patch.questions);
        }

        if (applyDefaultToExisting) {
          const classes = patch.classes ?? current.classes;

          await linkToExisting(tx, current.owner, current.owner_id, id, defaultClasses(classes));
        }

        const group = await tx.investmentAnalysisGroup.findUniqueOrThrow({
          include: GROUP_INCLUDE,
          where: { id },
        });

        return { group, removedFromAssets };
      }),
    );
  }

  // The full ordered list: `id` keeps/updates, no `id` creates, an active question missing from the list is archived.
  private async writeQuestions(
    tx: Tx,
    groupId: string,
    questions: NonNullable<GroupPatchRow['questions']>,
  ): Promise<void> {
    const active = await tx.investmentAnalysisQuestion.findMany({
      select: { id: true },
      where: { archived_at: null, group_id: groupId },
    });
    const kept = new Set(questions.flatMap((question) => (question.id ? [question.id] : [])));
    const dropped = active
      .filter((question) => !kept.has(question.id))
      .map((question) => question.id);

    if (dropped.length > 0) {
      await tx.investmentAnalysisQuestion.updateMany({
        data: { archived_at: new Date() },
        where: { id: { in: dropped } },
      });
    }

    for (const [position, question] of questions.entries()) {
      if (question.id) {
        await tx.investmentAnalysisQuestion.update({
          data: { hint: question.hint, position, text: question.text },
          where: { id: question.id },
        });
      } else {
        await tx.investmentAnalysisQuestion.create({
          data: { group_id: groupId, hint: question.hint, position, text: question.text },
        });
      }
    }
  }
}
