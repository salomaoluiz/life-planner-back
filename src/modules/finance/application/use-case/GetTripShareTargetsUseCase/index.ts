import { Inject } from '@nestjs/common';

import { FxRateEntry } from '@finance/application/dto/TripLink';
import { effectiveNeeds, rateMap } from '@finance/application/service/TripDetailRow';
import { buildShareTargets, ShareTargets } from '@finance/application/service/TripShareTargets';
import { IFinanceTripRepository } from '@finance/domain/repository';
import { FxNeed } from '@finance/domain/service/TripTotals';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface GetTripShareTargetsInput {
  resolveRates?: (needs: FxNeed[]) => Promise<FxRateEntry[]>;
  tripId: string;
}

// Spec 159 FR 10, 19: the shareable targets of a trip in BRL, ONE read of the rows and ONE batched rate read (only
// when a row is in another currency). The trip was authorized by the caller.
export class GetTripShareTargetsUseCase implements UseCaseWithParams<
  GetTripShareTargetsInput,
  ShareTargets
> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
  ) {}

  async execute(params: GetTripShareTargetsInput): Promise<ShareTargets> {
    const rows = await this.tripRepository.findRows(params.tripId);
    const needs = effectiveNeeds(rows);
    const found = needs.length > 0 && params.resolveRates ? await params.resolveRates(needs) : [];

    return buildShareTargets(rows, rateMap(found));
  }
}
