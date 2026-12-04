import { Inject } from '@nestjs/common';

import {
  CreateAnalysisGroupInput,
  CreateAnalysisGroupSchema,
} from '@investment/application/dto/Analysis';
import { resolveOwner } from '@investment/application/service/AllocationAssets';
import { matrixConflict, matrixRefusal } from '@investment/application/service/AnalysisAccess';
import { ensureOwnerWritable } from '@investment/application/service/OwnerWritable';
import { AnalysisGroupEntity } from '@investment/domain/entity/AnalysisEntity';
import { IAnalysisRepository } from '@investment/domain/repository';
import {
  MATRIX_GROUP_LIMIT,
  MATRIX_GROUP_NAME_IN_USE,
  MATRIX_QUESTION_LIMIT,
  MAX_GROUPS_PER_OWNER,
  MAX_QUESTIONS_PER_GROUP,
  nameKey,
  normalizeClasses,
  normalizeName,
  normalizeQuestions,
  normalizeWeight,
} from '@investment/domain/service/AnalysisGroupRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 142 FR 1-2, 6: a group with its classes and ordered questions at the end of the owner's order.
export class CreateAnalysisGroupUseCase implements UseCaseWithParams<
  CreateAnalysisGroupInput,
  AnalysisGroupEntity
> {
  constructor(@Inject('IAnalysisRepository') private readonly analysis: IAnalysisRepository) {}

  async execute(params: CreateAnalysisGroupInput): Promise<AnalysisGroupEntity> {
    const input = validate(CreateAnalysisGroupSchema, params);
    const owner = resolveOwner(input.accessibleOwners, input.ownerId);

    ensureOwnerWritable(input.accessibleOwners, owner);

    if (input.questions.length > MAX_QUESTIONS_PER_GROUP) {
      throw matrixRefusal(
        MATRIX_QUESTION_LIMIT,
        `A group has at most ${MAX_QUESTIONS_PER_GROUP} questions`,
      );
    }

    const existing = await this.analysis.findGroups(owner, false);
    const name = normalizeName(input.name);

    if (existing.length >= MAX_GROUPS_PER_OWNER) {
      throw matrixRefusal(
        MATRIX_GROUP_LIMIT,
        `An owner has at most ${MAX_GROUPS_PER_OWNER} groups`,
      );
    }
    if (existing.some((group) => nameKey(group.name) === nameKey(name))) {
      throw matrixConflict(MATRIX_GROUP_NAME_IN_USE, 'A group with this name already exists');
    }

    const [created] = await this.analysis.createGroups(
      owner,
      [
        {
          classes: normalizeClasses(input.classes),
          kind: input.kind,
          name,
          questions: normalizeQuestions(input.questions).map((question) => ({
            hint: question.hint ?? null,
            text: question.text,
          })),
          weight: normalizeWeight(input.kind, input.weight),
        },
      ],
      input.applyDefaultToExisting,
    );

    return created as AnalysisGroupEntity;
  }
}
