import { ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetGroupSuggestionsInput, GetGroupSuggestionsSchema } from '@stock/application/dto/Brand';
import { IStockBrandRepository } from '@stock/domain/repository';
import { groupSimilar, SuggestedGroup } from '@stock/domain/service/GroupSuggestion';

export interface GroupSuggestionOutput extends SuggestedGroup {
  key: string;
}

// Spec 133 FR 31: groups of >= 2 active items of the owner and unit with similar names, minus the dismissed ones.
// One statement for the candidates; the keys are hashed in one statement per group.
export class GetGroupSuggestionsUseCase implements UseCaseWithParams<
  GetGroupSuggestionsInput,
  GroupSuggestionOutput[]
> {
  constructor(
    @Inject('IStockBrandRepository') private readonly brandRepository: IStockBrandRepository,
  ) {}

  async execute(params: GetGroupSuggestionsInput): Promise<GroupSuggestionOutput[]> {
    const input = validate(GetGroupSuggestionsSchema, params);
    const access = input.accessibleOwners.find((owner) => owner.ownerId === input.ownerId);

    if (!access) {
      throw new ForbiddenException('Owner not accessible');
    }

    const { items, pairs } = await this.brandRepository.findGroupCandidates(access);
    const linked = new Set(pairs.map(([a, b]) => `${a}|${b}`));
    const groups = groupSimilar(
      items,
      (a, b) => linked.has(`${a.id}|${b.id}`) || linked.has(`${b.id}|${a.id}`),
    );

    if (groups.length === 0) {
      return [];
    }

    const dismissed = new Set(await this.brandRepository.findDismissedKeys(access));
    const keyed = await Promise.all(
      groups.map(async (group) => ({
        ...group,
        key: await this.brandRepository.groupKey(group.items.map((item) => item.id)),
      })),
    );

    return keyed.filter((group) => !dismissed.has(group.key));
  }
}
