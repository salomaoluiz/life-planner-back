import { Inject } from '@nestjs/common';

import { IFamilyMemberRepository } from '@family/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 180: the accepted (JOINED) member user ids of many families, ONE read, grouped by family id. A family without
// members is absent; no ids is no query.
export class FindFamilyMemberUserIdsUseCase implements UseCaseWithParams<
  { familyIds: string[] },
  Map<string, string[]>
> {
  constructor(
    @Inject('IFamilyMemberRepository') private readonly repository: IFamilyMemberRepository,
  ) {}

  async execute(params: { familyIds: string[] }): Promise<Map<string, string[]>> {
    const result = new Map<string, string[]>();

    if (params.familyIds.length === 0) {
      return result;
    }

    for (const row of await this.repository.findJoinedUserIds([...new Set(params.familyIds)])) {
      result.set(row.familyId, [...(result.get(row.familyId) ?? []), row.userId]);
    }

    return result;
  }
}
