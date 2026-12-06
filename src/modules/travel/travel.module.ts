import { Module } from '@nestjs/common';

import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';
import { CompareTripsUseCase } from '@travel/application/use-case/CompareTripsUseCase';
import { ConvertMemberTravelersToGuestsUseCase } from '@travel/application/use-case/ConvertMemberTravelersToGuestsUseCase';
import { CreateTripUseCase } from '@travel/application/use-case/CreateTripUseCase';
import { DeleteTripBudgetUseCase } from '@travel/application/use-case/DeleteTripBudgetUseCase';
import { DeleteTripsByOwnerUseCase } from '@travel/application/use-case/DeleteTripsByOwnerUseCase';
import { DeleteTripUseCase } from '@travel/application/use-case/DeleteTripUseCase';
import { GetActiveTravelModeTripsUseCase } from '@travel/application/use-case/GetActiveTravelModeTripsUseCase';
import { GetGuestSuggestionsUseCase } from '@travel/application/use-case/GetGuestSuggestionsUseCase';
import { GetTripBudgetUseCase } from '@travel/application/use-case/GetTripBudgetUseCase';
import { GetTripByIdUseCase } from '@travel/application/use-case/GetTripByIdUseCase';
import { GetTripLookupsUseCase } from '@travel/application/use-case/GetTripLookupsUseCase';
import { ListCompareCandidatesUseCase } from '@travel/application/use-case/ListCompareCandidatesUseCase';
import { ListTripsUseCase } from '@travel/application/use-case/ListTripsUseCase';
import { SetTravelModeUseCase } from '@travel/application/use-case/SetTravelModeUseCase';
import { SetTripBudgetUseCase } from '@travel/application/use-case/SetTripBudgetUseCase';
import { UpdateTripUseCase } from '@travel/application/use-case/UpdateTripUseCase';
import { TripBudgetDatasource } from '@travel/data/datasource/TripBudgetDatasource';
import { TripDatasource } from '@travel/data/datasource/TripDatasource';
import { TripBudgetRepository } from '@travel/data/repository/TripBudgetRepository';
import { TripRepository } from '@travel/data/repository/TripRepository';

const useCases = [
  AssertTripLinkableUseCase,
  CompareTripsUseCase,
  ConvertMemberTravelersToGuestsUseCase,
  CreateTripUseCase,
  DeleteTripBudgetUseCase,
  DeleteTripsByOwnerUseCase,
  DeleteTripUseCase,
  GetActiveTravelModeTripsUseCase,
  GetGuestSuggestionsUseCase,
  GetTripBudgetUseCase,
  GetTripByIdUseCase,
  GetTripLookupsUseCase,
  ListCompareCandidatesUseCase,
  ListTripsUseCase,
  SetTravelModeUseCase,
  SetTripBudgetUseCase,
  UpdateTripUseCase,
];

@Module({
  exports: [...useCases],
  providers: [
    ...useCases,
    { provide: 'ITripRepository', useClass: TripRepository },
    { provide: 'ITripDatasource', useClass: TripDatasource },
    { provide: 'ITripBudgetRepository', useClass: TripBudgetRepository },
    { provide: 'ITripBudgetDatasource', useClass: TripBudgetDatasource },
  ],
})
export class TravelModule {}
