import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  SetTripSavingsGoalInput,
  SetTripSavingsGoalSchema,
} from '@travel/application/dto/SavingsGoal';
import { ensureGoalWritable } from '@travel/application/service/SavingsGoalAccess';
import {
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripSavingsGoalEntity } from '@travel/domain/entity/TripSavingsGoalEntity';
import { MAX_SAVINGS_SOURCES, TripSavingsSourceKind } from '@travel/domain/enum';
import { ITripRepository, ITripSavingsGoalRepository } from '@travel/domain/repository';

export interface SetTripSavingsGoalResult {
  created: boolean;
  goal: TripSavingsGoalEntity;
  transferUnlinked: boolean;
  trip: TripEntity;
}

// Spec 161 FR 1-6, 19, section 4: creates or replaces the goal fields and the sources in one write.
export class SetTripSavingsGoalUseCase implements UseCaseWithParams<
  SetTripSavingsGoalInput,
  SetTripSavingsGoalResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSavingsGoalRepository') private readonly goals: ITripSavingsGoalRepository,
  ) {}

  private async checkSources(
    input: ReturnType<typeof SetTripSavingsGoalSchema.parse>,
    trip: TripEntity,
  ): Promise<void> {
    const keys = new Set<string>();
    const existing = await this.goals.findByTripId(trip.id);
    const kept = new Set(
      (existing?.sources ?? []).map((source) => source.accountId ?? source.assetId ?? ''),
    );

    for (const source of input.sources) {
      const id = source.kind === TripSavingsSourceKind.ACCOUNT ? source.accountId : source.assetId;
      const key = `${source.kind}:${id}`;

      if (!id) {
        throw tripRefusal('SAVINGS_SOURCE_NOT_OWNER', 'Choose an account or an investment');
      }
      if (keys.has(key)) {
        throw tripRefusal('SAVINGS_SOURCE_DUPLICATE', 'Each account or investment counts once');
      }

      keys.add(key);

      const info = input.sourceInfo.find((item) => item.kind === source.kind && item.id === id);

      if (!info || info.owner !== trip.owner || info.ownerId !== trip.ownerId) {
        throw tripRefusal(
          'SAVINGS_SOURCE_NOT_OWNER',
          'Only accounts and investments of the trip owner can be used',
        );
      }
      if (info.archived && !kept.has(id)) {
        throw tripRefusal('SAVINGS_SOURCE_ARCHIVED', 'An archived source cannot be added');
      }
    }
  }

  async execute(params: SetTripSavingsGoalInput): Promise<SetTripSavingsGoalResult> {
    const input = validate(SetTripSavingsGoalSchema, params);
    const loaded = await loadReadableTrip(this.trips, input.accessibleOwners, input.id);

    ensureGoalWritable(input.accessibleOwners, loaded);
    const trip = requirePlanned(loaded);

    if ((input.followBudget && !input.hasBudget) || (!input.followBudget && !input.targetAmount)) {
      throw tripRefusal('SAVINGS_TARGET_REQUIRED', 'Enter the target amount');
    }
    if (input.deadline > trip.startDate) {
      throw tripRefusal(
        'SAVINGS_DEADLINE_AFTER_START',
        'The deadline must be on or before the departure date',
      );
    }
    if (input.sources.length > MAX_SAVINGS_SOURCES) {
      throw tripRefusal('SAVINGS_TOO_MANY_SOURCES', 'A goal has at most 10 sources');
    }

    await this.checkSources(input, trip);

    const saved = await this.goals.save(
      trip.id,
      {
        deadline: input.deadline,
        followBudget: input.followBudget,
        sources: input.sources.map((source) => ({
          ...(source.accountId ? { accountId: source.accountId } : {}),
          ...(source.assetId ? { assetId: source.assetId } : {}),
          capAmount: source.capAmount,
          kind: source.kind,
        })),
        targetAmount: input.followBudget ? null : input.targetAmount,
      },
      input.userId,
    );

    return { ...saved, trip };
  }
}
