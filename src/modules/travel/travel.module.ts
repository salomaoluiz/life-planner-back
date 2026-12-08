import { Module } from '@nestjs/common';

import { AssertBookingLinkableUseCase } from '@travel/application/use-case/AssertBookingLinkableUseCase';
import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';
import { ClearPlaceVisitedUseCase } from '@travel/application/use-case/ClearPlaceVisitedUseCase';
import { CompareTripsUseCase } from '@travel/application/use-case/CompareTripsUseCase';
import { ConvertMemberTravelersToGuestsUseCase } from '@travel/application/use-case/ConvertMemberTravelersToGuestsUseCase';
import { CreateItineraryItemUseCase } from '@travel/application/use-case/CreateItineraryItemUseCase';
import { CreatePlaceCategoryUseCase } from '@travel/application/use-case/CreatePlaceCategoryUseCase';
import { CreateTripBookingUseCase } from '@travel/application/use-case/CreateTripBookingUseCase';
import { CreateTripPlaceUseCase } from '@travel/application/use-case/CreateTripPlaceUseCase';
import { CreateTripUseCase } from '@travel/application/use-case/CreateTripUseCase';
import { DeleteItineraryItemUseCase } from '@travel/application/use-case/DeleteItineraryItemUseCase';
import { DeletePlaceCategoriesByOwnerUseCase } from '@travel/application/use-case/DeletePlaceCategoriesByOwnerUseCase';
import { DeletePlaceCategoryUseCase } from '@travel/application/use-case/DeletePlaceCategoryUseCase';
import { DeleteTripBookingUseCase } from '@travel/application/use-case/DeleteTripBookingUseCase';
import { DeleteTripBudgetUseCase } from '@travel/application/use-case/DeleteTripBudgetUseCase';
import { DeleteTripPlaceUseCase } from '@travel/application/use-case/DeleteTripPlaceUseCase';
import { DeleteTripsByOwnerUseCase } from '@travel/application/use-case/DeleteTripsByOwnerUseCase';
import { DeleteTripUseCase } from '@travel/application/use-case/DeleteTripUseCase';
import { GetActiveTravelModeTripsUseCase } from '@travel/application/use-case/GetActiveTravelModeTripsUseCase';
import { GetGuestSuggestionsUseCase } from '@travel/application/use-case/GetGuestSuggestionsUseCase';
import { GetTripBookingsUseCase } from '@travel/application/use-case/GetTripBookingsUseCase';
import { GetTripBookingUseCase } from '@travel/application/use-case/GetTripBookingUseCase';
import { GetTripBudgetUseCase } from '@travel/application/use-case/GetTripBudgetUseCase';
import { GetTripByIdUseCase } from '@travel/application/use-case/GetTripByIdUseCase';
import { GetTripItineraryUseCase } from '@travel/application/use-case/GetTripItineraryUseCase';
import { GetTripLookupsUseCase } from '@travel/application/use-case/GetTripLookupsUseCase';
import { ListCompareCandidatesUseCase } from '@travel/application/use-case/ListCompareCandidatesUseCase';
import { ListPlaceCategoriesUseCase } from '@travel/application/use-case/ListPlaceCategoriesUseCase';
import { ListTripPlacesUseCase } from '@travel/application/use-case/ListTripPlacesUseCase';
import { ListTripsUseCase } from '@travel/application/use-case/ListTripsUseCase';
import { ListVisitedPlacesUseCase } from '@travel/application/use-case/ListVisitedPlacesUseCase';
import { ReorderItineraryDayUseCase } from '@travel/application/use-case/ReorderItineraryDayUseCase';
import { SetItineraryDayUseCase } from '@travel/application/use-case/SetItineraryDayUseCase';
import { SetPlaceVisitedUseCase } from '@travel/application/use-case/SetPlaceVisitedUseCase';
import { SetTravelModeUseCase } from '@travel/application/use-case/SetTravelModeUseCase';
import { SetTripBudgetUseCase } from '@travel/application/use-case/SetTripBudgetUseCase';
import { UpdateItineraryItemUseCase } from '@travel/application/use-case/UpdateItineraryItemUseCase';
import { UpdatePlaceCategoryUseCase } from '@travel/application/use-case/UpdatePlaceCategoryUseCase';
import { UpdateTripBookingUseCase } from '@travel/application/use-case/UpdateTripBookingUseCase';
import { UpdateTripPlaceUseCase } from '@travel/application/use-case/UpdateTripPlaceUseCase';
import { UpdateTripUseCase } from '@travel/application/use-case/UpdateTripUseCase';
import { TripBookingAttachmentDatasource } from '@travel/data/datasource/TripBookingAttachmentDatasource';
import { TripBookingDatasource } from '@travel/data/datasource/TripBookingDatasource';
import { TripBudgetDatasource } from '@travel/data/datasource/TripBudgetDatasource';
import { TripDatasource } from '@travel/data/datasource/TripDatasource';
import { TripItineraryDatasource } from '@travel/data/datasource/TripItineraryDatasource';
import { TripPlaceCategoryDatasource } from '@travel/data/datasource/TripPlaceCategoryDatasource';
import { TripPlaceDatasource } from '@travel/data/datasource/TripPlaceDatasource';
import { TripBookingAttachmentRepository } from '@travel/data/repository/TripBookingAttachmentRepository';
import { TripBookingRepository } from '@travel/data/repository/TripBookingRepository';
import { TripBudgetRepository } from '@travel/data/repository/TripBudgetRepository';
import { TripItineraryRepository } from '@travel/data/repository/TripItineraryRepository';
import { TripPlaceCategoryRepository } from '@travel/data/repository/TripPlaceCategoryRepository';
import { TripPlaceRepository } from '@travel/data/repository/TripPlaceRepository';
import { TripRepository } from '@travel/data/repository/TripRepository';

const useCases = [
  AssertBookingLinkableUseCase,
  CreateTripBookingUseCase,
  DeleteTripBookingUseCase,
  GetTripBookingsUseCase,
  GetTripBookingUseCase,
  UpdateTripBookingUseCase,
  CreateItineraryItemUseCase,
  DeleteItineraryItemUseCase,
  GetTripItineraryUseCase,
  ReorderItineraryDayUseCase,
  SetItineraryDayUseCase,
  UpdateItineraryItemUseCase,
  ClearPlaceVisitedUseCase,
  CreatePlaceCategoryUseCase,
  CreateTripPlaceUseCase,
  DeletePlaceCategoriesByOwnerUseCase,
  DeletePlaceCategoryUseCase,
  DeleteTripPlaceUseCase,
  ListPlaceCategoriesUseCase,
  ListTripPlacesUseCase,
  ListVisitedPlacesUseCase,
  SetPlaceVisitedUseCase,
  UpdatePlaceCategoryUseCase,
  UpdateTripPlaceUseCase,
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
    { provide: 'ITripBookingAttachmentRepository', useClass: TripBookingAttachmentRepository },
    { provide: 'ITripBookingAttachmentDatasource', useClass: TripBookingAttachmentDatasource },
    { provide: 'ITripBookingRepository', useClass: TripBookingRepository },
    { provide: 'ITripBookingDatasource', useClass: TripBookingDatasource },
    { provide: 'ITripBudgetRepository', useClass: TripBudgetRepository },
    { provide: 'ITripBudgetDatasource', useClass: TripBudgetDatasource },
    { provide: 'ITripItineraryRepository', useClass: TripItineraryRepository },
    { provide: 'ITripItineraryDatasource', useClass: TripItineraryDatasource },
    { provide: 'ITripPlaceRepository', useClass: TripPlaceRepository },
    { provide: 'ITripPlaceDatasource', useClass: TripPlaceDatasource },
    { provide: 'ITripPlaceCategoryRepository', useClass: TripPlaceCategoryRepository },
    { provide: 'ITripPlaceCategoryDatasource', useClass: TripPlaceCategoryDatasource },
  ],
})
export class TravelModule {}
