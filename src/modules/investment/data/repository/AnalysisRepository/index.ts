import { Inject, Injectable } from '@nestjs/common';

import { InvestmentMapper } from '@investment/data/datasource/mapper/InvestmentMapper';
import {
  AnalysisAnswerRow,
  AnalysisGroupRow,
  IAnalysisDatasource,
} from '@investment/data/repository/datasource/IAnalysisDatasource';
import {
  AnalysisClassLink,
  AnalysisGroupEntity,
  ReviewAnswerEntity,
} from '@investment/domain/entity/AnalysisEntity';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { AnalysisAnswer, AnalysisGroupKind, InvestmentAssetClass } from '@investment/domain/enum';
import {
  GroupPatch,
  IAnalysisRepository,
  MatrixReviewRow,
  NewAnalysisGroup,
} from '@investment/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

type Access = Pick<OwnerAccess, 'owner' | 'ownerId'>;

function toAnswer(row: AnalysisAnswerRow): ReviewAnswerEntity {
  return {
    answer: row.answer ? AnalysisAnswer[row.answer] : null,
    groupId: row.group_id,
    groupKind: AnalysisGroupKind[row.group_kind],
    groupName: row.group_name,
    groupPosition: row.group_position,
    groupWeight: row.group_weight,
    questionHint: row.question_hint,
    questionId: row.question_id,
    questionPosition: row.question_position,
    questionText: row.question_text,
    reviewId: row.review_id,
  };
}
function toClass(item: AnalysisClassLink) {
  return { asset_class: item.assetClass, is_default: item.isDefault };
}
function toDate(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}
function toGroup(row: AnalysisGroupRow): AnalysisGroupEntity {
  return {
    archivedAt: row.archived_at,
    assetCount: row._count.asset_links,
    classes: row.classes
      .map((item) => ({
        assetClass: InvestmentAssetClass[item.asset_class],
        isDefault: item.is_default,
      }))
      .sort((a, b) => a.assetClass.localeCompare(b.assetClass)),
    id: row.id,
    kind: AnalysisGroupKind[row.kind],
    name: row.name,
    owner: OwnerType[row.owner],
    ownerId: row.owner_id,
    position: row.position,
    questions: row.questions.map((question) => ({
      hint: question.hint,
      id: question.id,
      position: question.position,
      text: question.text,
    })),
    weight: row.weight,
  };
}

@Injectable()
export class AnalysisRepository implements IAnalysisRepository {
  constructor(
    @Inject('IAnalysisDatasource')
    private readonly datasource: IAnalysisDatasource,
  ) {}

  async countMatrixReviews(assetId: string): Promise<number> {
    return this.datasource.countMatrixReviews(assetId);
  }

  async createGroups(
    access: Access,
    groups: NewAnalysisGroup[],
    applyDefaultsToExisting: boolean,
  ): Promise<AnalysisGroupEntity[]> {
    const rows = await this.datasource.createGroups(
      access.owner,
      access.ownerId,
      groups.map((group) => ({ ...group, classes: group.classes.map(toClass) })),
      applyDefaultsToExisting,
    );

    return rows.map(toGroup);
  }

  async deleteByOwner(access: Access): Promise<void> {
    await this.datasource.deleteByOwner(access.owner, access.ownerId);
  }

  async findAnswers(reviewIds: string[]): Promise<ReviewAnswerEntity[]> {
    return (await this.datasource.findAnswers(reviewIds)).map(toAnswer);
  }

  async findAssetGroups(assetId: string): Promise<AnalysisGroupEntity[]> {
    return (await this.datasource.findAssetGroups(assetId)).map(toGroup);
  }

  async findGroupById(id: string): Promise<AnalysisGroupEntity | undefined> {
    const row = await this.datasource.findGroupById(id);

    return row ? toGroup(row) : undefined;
  }

  async findGroups(access: Access, includeArchived: boolean): Promise<AnalysisGroupEntity[]> {
    return (await this.datasource.findGroups(access.owner, access.ownerId, includeArchived)).map(
      toGroup,
    );
  }

  async findLatestAnswers(
    assetId: string,
    questionIds: string[],
  ): Promise<Map<string, AnalysisAnswer>> {
    const rows = await this.datasource.findLatestAnswers(assetId, questionIds);

    return new Map(rows.map((row) => [row.question_id, AnalysisAnswer[row.answer]]));
  }

  async findMatrixReviews(
    assetId: string,
    after: { id: string; reviewedOn: string } | undefined,
    limit: number,
  ): Promise<MatrixReviewRow[]> {
    const rows = await this.datasource.findMatrixReviews(
      assetId,
      after ? { id: after.id, reviewedOn: toDate(after.reviewedOn) } : undefined,
      limit,
    );

    return rows.map((row) => ({
      answered: row.matrix_answered ?? 0,
      byName: row.reviewed_by_name,
      failed: row.matrix_failed ?? false,
      note: row.note,
      reviewedOn: InvestmentMapper.toCalendarDate(row.reviewed_on),
      reviewId: row.id,
      score: row.matrix_score,
      total: row.matrix_total ?? 0,
    }));
  }

  async replaceAssetGroups(assetId: string, groupIds: string[]): Promise<void> {
    await this.datasource.replaceAssetGroups(assetId, groupIds);
  }

  async setOrder(access: Access, ids: string[]): Promise<void> {
    await this.datasource.setOrder(access.owner, access.ownerId, ids);
  }

  async syncAssetDefaults(
    asset: Parameters<IAnalysisRepository['syncAssetDefaults']>[0],
    dropOthers: boolean,
  ): Promise<void> {
    await this.datasource.syncAssetDefaults(asset, dropOthers);
  }

  async updateGroup(id: string, patch: GroupPatch, applyDefaultToExisting: boolean) {
    const { group, removedFromAssets } = await this.datasource.updateGroup(
      id,
      {
        archived: patch.archived,
        classes: patch.classes?.map(toClass),
        kind: patch.kind,
        name: patch.name,
        questions: patch.questions?.map((question) => ({
          hint: question.hint ?? null,
          id: question.id,
          text: question.text,
        })),
        weight: patch.weight,
      },
      applyDefaultToExisting,
    );

    return { group: toGroup(group), removedFromAssets };
  }
}
