import { Inject } from '@nestjs/common';

import { FxRateEntry } from '@finance/application/dto/TripLink';
import { detailRowsOf, effectiveNeeds, rateMap } from '@finance/application/service/TripDetailRow';
import { TripDetailRow, TripRow } from '@finance/domain/entity/TripLink';
import { IFinanceTripRepository } from '@finance/domain/repository';
import { FxNeed } from '@finance/domain/service/TripTotals';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface GetTripsDetailRowsInput {
  resolveRates?: (needs: FxNeed[]) => Promise<FxRateEntry[]>;
  tripIds: string[];
}
export interface TripsDetailRows {
  approxMissing: Record<string, number>;
  rows: Record<string, TripDetailRow[]>;
}

// Spec 148 FR 16 to 18: the effective rows of several trips in BRL, ONE read of the rows and ONE batched rate read
// (only when a row is in another currency). The trips were authorized by the caller.
export class GetTripsDetailRowsUseCase implements UseCaseWithParams<
  GetTripsDetailRowsInput,
  TripsDetailRows
> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
  ) {}

  async execute(params: GetTripsDetailRowsInput): Promise<TripsDetailRows> {
    const stored = await this.tripRepository.findRowsByTrips(params.tripIds);
    const byTrip = new Map<string, TripRow[]>(params.tripIds.map((id) => [id, []]));

    for (const { row, tripId } of stored) {
      byTrip.get(tripId)?.push(row);
    }

    const needs = new Map<string, FxNeed>();

    for (const need of effectiveNeeds(stored.map((entry) => entry.row))) {
      needs.set(`${need.currency}|${need.date}`, need);
    }

    const found =
      needs.size > 0 && params.resolveRates ? await params.resolveRates([...needs.values()]) : [];
    const rates = rateMap(found);
    const result: TripsDetailRows = { approxMissing: {}, rows: {} };

    for (const [tripId, rows] of byTrip) {
      const { approxMissing, detail } = detailRowsOf(rows, rates);

      result.approxMissing[tripId] = approxMissing;
      result.rows[tripId] = detail;
    }

    return result;
  }
}
