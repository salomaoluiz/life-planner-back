import { BadRequestException, Inject } from '@nestjs/common';

import {
  ImportMatrixTemplateInput,
  ImportMatrixTemplateSchema,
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
import { getTemplate, TEMPLATE_KEYS } from '@investment/domain/service/SuggestedMatrixTemplate';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

const SUFFIX = { 'en-US': '(copy)', 'pt-BR': '(cópia)' } as const;

// Spec 142 FR 23-24: creates the chosen template groups in the chosen locale (their texts become the owner's data). A
// name that exists gets the copy suffix.
export class ImportMatrixTemplateUseCase implements UseCaseWithParams<
  ImportMatrixTemplateInput,
  AnalysisGroupEntity[]
> {
  constructor(@Inject('IAnalysisRepository') private readonly analysis: IAnalysisRepository) {}

  async execute(params: ImportMatrixTemplateInput): Promise<AnalysisGroupEntity[]> {
    const input = validate(ImportMatrixTemplateSchema, params);
    const owner = resolveOwner(input.accessibleOwners, input.ownerId);

    ensureOwnerWritable(input.accessibleOwners, owner);

    if (input.keys.some((key) => !TEMPLATE_KEYS.includes(key))) {
      throw new BadRequestException('Unknown template key');
    }

    const chosen = getTemplate(input.locale, input.keys);
    const existing = await this.analysis.findGroups(owner, false);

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
        questions: group.questions,
        weight: group.weight,
      };
    });

    return this.analysis.createGroups(owner, groups, input.applyDefaultsToExisting);
  }
}
