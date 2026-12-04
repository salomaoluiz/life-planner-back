import { Injectable } from '@nestjs/common';

import { TransactionLookups } from '@api/finance/v1/dto/transaction.dto';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import TransactionEntity from '@finance/domain/entity/TransactionEntity';
import { GetTripLookupsUseCase } from '@travel/application/use-case/GetTripLookupsUseCase';

// Spec 144 rule 20: adds `lookups.trips` for the rows that belong to a trip. One extra read, and only when a row has a
// `tripId`; a trip the caller cannot read is left out (the row shows no chip).
@Injectable()
export class TripLookupsService {
  constructor(private readonly getTripLookupsUseCase: GetTripLookupsUseCase) {}

  async attach(
    accessibleOwners: OwnerAccess[],
    rows: TransactionEntity[],
    lookups: TransactionLookups,
  ): Promise<TransactionLookups> {
    const ids = rows.map((row) => row.tripId).filter((id): id is string => id !== null);

    if (ids.length === 0) {
      return lookups;
    }

    const trips = await this.getTripLookupsUseCase.execute({ accessibleOwners, ids });

    return {
      ...lookups,
      trips: Object.fromEntries(
        trips.map((trip) => [trip.id, { color: trip.color, icon: trip.icon, name: trip.name }]),
      ),
    };
  }
}
