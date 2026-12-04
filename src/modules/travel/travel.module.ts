import { Module } from '@nestjs/common';

import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';
import { ConvertMemberTravelersToGuestsUseCase } from '@travel/application/use-case/ConvertMemberTravelersToGuestsUseCase';
import { CreateTripUseCase } from '@travel/application/use-case/CreateTripUseCase';
import { DeleteTripsByOwnerUseCase } from '@travel/application/use-case/DeleteTripsByOwnerUseCase';
import { DeleteTripUseCase } from '@travel/application/use-case/DeleteTripUseCase';
import { GetGuestSuggestionsUseCase } from '@travel/application/use-case/GetGuestSuggestionsUseCase';
import { GetTripByIdUseCase } from '@travel/application/use-case/GetTripByIdUseCase';
import { GetTripLookupsUseCase } from '@travel/application/use-case/GetTripLookupsUseCase';
import { ListTripsUseCase } from '@travel/application/use-case/ListTripsUseCase';
import { UpdateTripUseCase } from '@travel/application/use-case/UpdateTripUseCase';
import { TripDatasource } from '@travel/data/datasource/TripDatasource';
import { TripRepository } from '@travel/data/repository/TripRepository';

const useCases = [
  AssertTripLinkableUseCase,
  ConvertMemberTravelersToGuestsUseCase,
  CreateTripUseCase,
  DeleteTripsByOwnerUseCase,
  DeleteTripUseCase,
  GetGuestSuggestionsUseCase,
  GetTripByIdUseCase,
  GetTripLookupsUseCase,
  ListTripsUseCase,
  UpdateTripUseCase,
];

@Module({
  exports: [...useCases],
  providers: [
    ...useCases,
    { provide: 'ITripRepository', useClass: TripRepository },
    { provide: 'ITripDatasource', useClass: TripDatasource },
  ],
})
export class TravelModule {}
