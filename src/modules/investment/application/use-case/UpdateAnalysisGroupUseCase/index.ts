import { Inject, NotFoundException } from '@nestjs/common';

import {
  UpdateAnalysisGroupData,
  UpdateAnalysisGroupInput,
  UpdateAnalysisGroupSchema,
} from '@investment/application/dto/Analysis';
import { matrixConflict, matrixRefusal } from '@investment/application/service/AnalysisAccess';
import { ensureOwnerWritable } from '@investment/application/service/OwnerWritable';
import { AnalysisGroupEntity } from '@investment/domain/entity/AnalysisEntity';
import { hasOwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { AnalysisGroupKind } from '@investment/domain/enum';
import { IAnalysisRepository } from '@investment/domain/repository';
import {
  MATRIX_GROUP_LIMIT,
  MATRIX_GROUP_NAME_IN_USE,
  MATRIX_QUESTION_LIMIT,
  MATRIX_QUESTION_NOT_LINKED,
  MAX_GROUPS_PER_OWNER,
  MAX_QUESTIONS_PER_GROUP,
  nameKey,
  normalizeClasses,
  normalizeName,
  normalizeQuestions,
  normalizeWeight,
} from '@investment/domain/service/AnalysisGroupRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { validate } from '@shared/infra/validation';

export interface UpdateAnalysisGroupResult {
  group: AnalysisGroupEntity;
  removedFromAssets: number;
}

// Spec 142 FR 3-6: edits apply to the next reviews (past answers keep their snapshot). Archiving is the only removal;
// a class that leaves the group drops it from the assets of that class (the count comes back for the warning).
export class UpdateAnalysisGroupUseCase implements UseCaseWithParams<
  UpdateAnalysisGroupInput,
  UpdateAnalysisGroupResult
> {
  constructor(@Inject('IAnalysisRepository') private readonly analysis: IAnalysisRepository) {}

  async execute(params: UpdateAnalysisGroupInput): Promise<UpdateAnalysisGroupResult> {
    const input = validate(UpdateAnalysisGroupSchema, params);
    const group = await this.analysis.findGroupById(input.id);

    if (!group || !hasOwnerAccess(input.accessibleOwners, group)) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, group);

    const kind = input.kind ?? group.kind;
    const weight = normalizeWeight(kind, input.weight === undefined ? group.weight : input.weight);

    if (kind === AnalysisGroupKind.WEIGHTED && weight === null) {
      throw new ValidationError([
        { code: 'custom', field: 'weight', message: 'Weight is required' },
      ]);
    }

    await this.assertName(input, group);
    this.assertQuestions(input.questions, group);

    return this.analysis.updateGroup(
      group.id,
      {
        archived: input.archived,
        classes: input.classes ? normalizeClasses(input.classes) : undefined,
        kind: input.kind,
        name: input.name === undefined ? undefined : normalizeName(input.name),
        questions: input.questions ? normalizeQuestions(input.questions) : undefined,
        weight: input.kind !== undefined || input.weight !== undefined ? weight : undefined,
      },
      input.applyDefaultToExisting,
    );
  }

  // Names are unique among non-archived groups: checked when the name changes or the group comes back.
  private async assertName(
    input: UpdateAnalysisGroupData,
    group: AnalysisGroupEntity,
  ): Promise<void> {
    const reactivates = input.archived === false && group.archivedAt !== null;
    const renames = input.name !== undefined && nameKey(input.name) !== nameKey(group.name);

    if (!reactivates && !renames) {
      return;
    }

    const active = await this.analysis.findGroups(group, false);
    const name = nameKey(input.name ?? group.name);

    if (reactivates && active.length >= MAX_GROUPS_PER_OWNER) {
      throw matrixRefusal(
        MATRIX_GROUP_LIMIT,
        `An owner has at most ${MAX_GROUPS_PER_OWNER} groups`,
      );
    }
    if (active.some((other) => other.id !== group.id && nameKey(other.name) === name)) {
      throw matrixConflict(MATRIX_GROUP_NAME_IN_USE, 'A group with this name already exists');
    }
  }

  private assertQuestions(
    questions: UpdateAnalysisGroupInput['questions'],
    group: AnalysisGroupEntity,
  ): void {
    if (!questions) {
      return;
    }
    if (questions.length > MAX_QUESTIONS_PER_GROUP) {
      throw matrixRefusal(
        MATRIX_QUESTION_LIMIT,
        `A group has at most ${MAX_QUESTIONS_PER_GROUP} questions`,
      );
    }

    const own = new Set(group.questions.map((question) => question.id));

    if (questions.some((question) => question.id !== undefined && !own.has(question.id))) {
      throw matrixRefusal(MATRIX_QUESTION_NOT_LINKED, 'A question does not belong to this group');
    }
  }
}
