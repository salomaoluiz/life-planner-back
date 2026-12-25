import { BadRequestException, Inject } from '@nestjs/common';

import { FindRoutineLinkCandidatesInput } from '@finance/application/dto/RoutineLink';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { RoutineLinkCandidate } from '@finance/domain/entity/RoutineLink';
import { isPeriodValid } from '@finance/domain/entity/TransactionFilter';
import { IFinanceRoutineRepository } from '@finance/domain/repository';
import { addDays } from '@finance/domain/service/RecurrenceSchedule';
import { SUGGESTION_LIMIT } from '@finance/domain/service/RoutineExpenseSuggestions';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const ROUTINE_CANDIDATES_PAGE_SIZE = 30;
const DEFAULT_PERIOD_DAYS = 90;

export interface FindRoutineLinkCandidatesResult {
  items: RoutineLinkCandidate[];
  nextCursor: null | string;
  // First page only, at most 10, never repeated in `items`.
  suggestions?: RoutineLinkCandidate[];
}

// Spec 187 FR 7-9: the owners the caller may link (section 4), then one keyset page of groups not yet in the routine and,
// on the first page, the suggestions. An archived routine still lists candidates (the write is refused later).
export class FindRoutineLinkCandidatesUseCase implements UseCaseWithParams<
  FindRoutineLinkCandidatesInput,
  FindRoutineLinkCandidatesResult
> {
  constructor(
    @Inject('IFinanceRoutineRepository')
    private readonly routineRepository: IFinanceRoutineRepository,
  ) {}

  async execute(params: FindRoutineLinkCandidatesInput): Promise<FindRoutineLinkCandidatesResult> {
    const to = params.to ?? params.today;
    const from = params.from ?? addDays(to, -DEFAULT_PERIOD_DAYS);

    if (!isPeriodValid(from, to)) {
      throw new BadRequestException('The period must be at most 2 years');
    }

    const owners = linkableOwners(params);

    if (owners.length === 0) {
      return { items: [], nextCursor: null };
    }

    const common = {
      from,
      owners,
      readableOwners: params.accessibleOwners,
      routineId: params.routine.id,
      to,
    };
    const first = params.cursor === undefined;
    const [found, suggested] = await Promise.all([
      this.routineRepository.findCandidates({
        ...common,
        cursor: params.cursor,
        limit: ROUTINE_CANDIDATES_PAGE_SIZE,
        q: params.q,
      }),
      first
        ? this.routineRepository.findSuggestions({ ...common, limit: SUGGESTION_LIMIT })
        : Promise.resolve([]),
    ]);
    const page = found.slice(0, ROUTINE_CANDIDATES_PAGE_SIZE);
    const last = page[page.length - 1];
    const suggestions = suggested.slice(0, SUGGESTION_LIMIT);
    const taken = new Set(suggestions.map((candidate) => candidate.groupId));
    const nextCursor =
      found.length > ROUTINE_CANDIDATES_PAGE_SIZE && last ? `${last.date}|${last.groupId}` : null;

    return {
      items: first ? page.filter((candidate) => !taken.has(candidate.groupId)) : page,
      nextCursor,
      ...(first ? { suggestions } : {}),
    };
  }
}

function linkableOwners(params: FindRoutineLinkCandidatesInput): OwnerAccess[] {
  const { actorUserId, routine } = params;

  if (routine.ownerType === OwnerType.USER) {
    return actorUserId === routine.ownerId
      ? [{ owner: OwnerType.USER, ownerId: routine.ownerId }]
      : [];
  }

  return [
    { owner: OwnerType.FAMILY, ownerId: routine.ownerId },
    { owner: OwnerType.USER, ownerId: actorUserId },
  ];
}
