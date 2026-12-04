import { Inject, NotFoundException } from '@nestjs/common';

import {
  CopyAnalysisGroupsInput,
  CopyAnalysisGroupsSchema,
} from '@investment/application/dto/Analysis';
import { resolveOwner } from '@investment/application/service/AllocationAssets';
import { matrixRefusal } from '@investment/application/service/AnalysisAccess';
import { ensureOwnerWritable } from '@investment/application/service/OwnerWritable';
import { AnalysisGroupEntity } from '@investment/domain/entity/AnalysisEntity';
import { IAnalysisRepository } from '@investment/domain/repository';
import {
  MATRIX_GROUP_LIMIT,
  MAX_GROUPS_PER_OWNER,
  nameKey,
  uniqueName,
} from '@investment/domain/service/AnalysisGroupRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

const SUFFIX = { 'en-US': '(copy)', 'pt-BR': '(cópia)' } as const;

// Spec 142 FR 7: copies groups of a readable owner (all by default) into a writable one. The copies never link to the
// source; a name that exists gets the locale suffix. 403 when the source or the target is not reachable.
export class CopyAnalysisGroupsUseCase implements UseCaseWithParams<
  CopyAnalysisGroupsInput,
  AnalysisGroupEntity[]
> {
  constructor(@Inject('IAnalysisRepository') private readonly analysis: IAnalysisRepository) {}

  async execute(params: CopyAnalysisGroupsInput): Promise<AnalysisGroupEntity[]> {
    const input = validate(CopyAnalysisGroupsSchema, params);
    const from = resolveOwner(input.accessibleOwners, input.fromOwnerId);
    const to = resolveOwner(input.accessibleOwners, input.toOwnerId);

    ensureOwnerWritable(input.accessibleOwners, to);

    const [source, existing] = await Promise.all([
      this.analysis.findGroups(from, false),
      this.analysis.findGroups(to, false),
    ]);
    const chosen = input.groupIds
      ? input.groupIds.map((id) => {
          const group = source.find((item) => item.id === id);

          if (!group) {
            throw new NotFoundException();
          }

          return group;
        })
      : source;

    if (existing.length + chosen.length > MAX_GROUPS_PER_OWNER) {
      throw matrixRefusal(
        MATRIX_GROUP_LIMIT,
        `An owner has at most ${MAX_GROUPS_PER_OWNER} groups`,
      );
    }

    const taken = new Set(existing.map((group) => nameKey(group.name)));
    const groups = chosen.map((group) => {
      const name = uniqueName(group.name, SUFFIX[input.locale], taken);

      taken.add(nameKey(name));

      return {
        classes: group.classes,
        kind: group.kind,
        name,
        questions: group.questions.map((question) => ({
          hint: question.hint,
          text: question.text,
        })),
        weight: group.weight,
      };
    });

    return chosen.length === 0
      ? []
      : this.analysis.createGroups(to, groups, input.applyDefaultsToExisting);
  }
}
