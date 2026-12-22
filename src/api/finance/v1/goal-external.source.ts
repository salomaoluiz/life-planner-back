import { Inject, Injectable } from '@nestjs/common';

import { TripSavingsGoalService } from '@api/travel/v1/trip-savings-goal.service';
import { GoalAssetFigure, GoalTripGoals, IGoalExternalSource } from '@finance/domain/repository';
import { GetAssetValuesAtUseCase } from '@investment/application/use-case/GetAssetValuesAtUseCase';
import { FindOwnerTripSavingsGoalsUseCase } from '@travel/application/use-case/FindOwnerTripSavingsGoalsUseCase';
import { TripSavingsSourceKind } from '@travel/domain/enum';

// Spec 168 §14: binds finance's `IGoalExternalSource` port. The asset values are the 161 ones (`GetAssetValuesAtUseCase`,
// ONE read of the assets, quotes, valuations and closes for any number of assets and days); the trip goals are the 161
// goals of the readable trips that have not started, as read only cards plus their sources for the overlap warning.
@Injectable()
export class GoalExternalSource implements IGoalExternalSource {
  constructor(
    @Inject(GetAssetValuesAtUseCase)
    private readonly assetValuesUseCase: GetAssetValuesAtUseCase,
    @Inject(FindOwnerTripSavingsGoalsUseCase)
    private readonly tripGoalsUseCase: FindOwnerTripSavingsGoalsUseCase,
    @Inject(TripSavingsGoalService)
    private readonly tripSavingsGoalService: TripSavingsGoalService,
  ) {}

  async assetFigures(
    params: Parameters<IGoalExternalSource['assetFigures']>[0],
  ): Promise<GoalAssetFigure[]> {
    const values = await this.assetValuesUseCase.execute(params);

    return values.map((value) => ({
      archived: value.archived,
      assetClass: value.assetClass,
      contribution: value.contribution,
      id: value.id,
      name: value.name,
      owner: value.owner,
      ownerId: value.ownerId,
      rateMissing: value.rateMissing,
      values: value.values,
    }));
  }

  async tripGoals(params: Parameters<IGoalExternalSource['tripGoals']>[0]): Promise<GoalTripGoals> {
    const entries = await this.tripGoalsUseCase.execute({
      accessibleOwners: params.owners,
      today: params.today,
    });

    return {
      cards: params.cards
        ? await this.tripSavingsGoalService.goalCards(params.owners, entries, params.today)
        : [],
      sources: entries.flatMap(({ goal, trip }) =>
        goal.sources.flatMap((source) => {
          const id = source.accountId ?? source.assetId;

          return id
            ? [
                {
                  capped: source.capAmount !== null,
                  id,
                  kind:
                    source.kind === TripSavingsSourceKind.ACCOUNT
                      ? ('ACCOUNT' as const)
                      : ('ASSET' as const),
                  tripId: trip.id,
                  tripName: trip.name,
                },
              ]
            : [];
        }),
      ),
    };
  }
}
