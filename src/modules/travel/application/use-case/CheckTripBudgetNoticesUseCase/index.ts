import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  CheckTripBudgetNoticesInput,
  CheckTripBudgetNoticesSchema,
} from '@travel/application/dto/Notice';
import { ITripNoticeRepository } from '@travel/domain/repository';
import { nextBudgetNotice } from '@travel/domain/service/TripBudgetNotice';

export interface BudgetNotice {
  level: 'OVER' | 'WARNING';
  tripId: string;
  userId: string;
}

// Spec 157 FR 18: for each user of each observed trip, decides whether the total state crossed up (OK < WARNING < OVER) and
// stores the new last-notified state in the same call. ONE read of the stored states for the whole tick.
export class CheckTripBudgetNoticesUseCase implements UseCaseWithParams<
  CheckTripBudgetNoticesInput,
  BudgetNotice[]
> {
  constructor(@Inject('ITripNoticeRepository') private readonly notices: ITripNoticeRepository) {}

  async execute(params: CheckTripBudgetNoticesInput): Promise<BudgetNotice[]> {
    const input = validate(CheckTripBudgetNoticesSchema, params);

    if (input.observed.length === 0) {
      return [];
    }

    const stored = await this.notices.getBudgetStates(
      input.observed.map((item) => item.tripId),
      [...new Set(input.observed.flatMap((item) => item.userIds))],
    );
    const last = new Map(stored.map((row) => [`${row.tripId}:${row.userId}`, row.state]));
    const result: BudgetNotice[] = [];

    for (const item of input.observed) {
      for (const userId of item.userIds) {
        const next = nextBudgetNotice(last.get(`${item.tripId}:${userId}`) ?? null, item.state);

        if (next.store) {
          await this.notices.saveBudgetState(item.tripId, userId, next.store);
        }
        if (next.notify) {
          result.push({ level: next.notify, tripId: item.tripId, userId });
        }
      }
    }

    return result;
  }
}
