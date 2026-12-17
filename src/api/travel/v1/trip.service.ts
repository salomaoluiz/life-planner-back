import { ConflictException, Injectable } from '@nestjs/common';

import { AttachmentFilesService } from '@api/travel/v1/attachment-files.service';
import {
  GuestsApiType,
  TravelModeApiType,
  TripApiType,
  TripItemApiType,
  TripsApiType,
} from '@api/travel/v1/dto/trip.dto';
import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripSettlementService } from '@api/travel/v1/trip-settlement.service';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { GetFamilyMembersUseCase } from '@family/application/use-case/GetFamilyMembersUseCase';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { FamilyMemberStatus } from '@family/domain/enum';
import { CountTripRowsUseCase } from '@finance/application/use-case/CountTripRowsUseCase';
import { GetCategoryIconsUseCase } from '@finance/application/use-case/GetCategoryIconsUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { CreateTripUseCase } from '@travel/application/use-case/CreateTripUseCase';
import { DeleteTripUseCase } from '@travel/application/use-case/DeleteTripUseCase';
import { GetActiveTravelModeTripsUseCase } from '@travel/application/use-case/GetActiveTravelModeTripsUseCase';
import { GetGuestSuggestionsUseCase } from '@travel/application/use-case/GetGuestSuggestionsUseCase';
import { GetTripByIdUseCase } from '@travel/application/use-case/GetTripByIdUseCase';
import { ListTripsUseCase } from '@travel/application/use-case/ListTripsUseCase';
import { RedistributeTravelerSharesUseCase } from '@travel/application/use-case/RedistributeTravelerSharesUseCase';
import { ResolveDestinationGeoUseCase } from '@travel/application/use-case/ResolveDestinationGeoUseCase';
import { SetTravelModeUseCase } from '@travel/application/use-case/SetTravelModeUseCase';
import { UpdateTripUseCase } from '@travel/application/use-case/UpdateTripUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripView } from '@travel/domain/entity/TripEntity';
import { TripGroup, TripStatus, TripTravelerKind } from '@travel/domain/enum';
import { travelModeOf } from '@travel/domain/service/TravelMode';

type Body = Record<string, unknown>;

function toTripOutput(trip: TripView, userId: string): TripApiType {
  const estimate = trip.estimate;

  return {
    ...(trip.closedAt ? { closedAt: trip.closedAt.toISOString() } : {}),
    closingAvailable: trip.closingAvailable,
    color: trip.color,
    ...(trip.currency ? { currency: trip.currency } : {}),
    destinations: trip.destinations.map((destination) => ({
      countryCode: destination.countryCode,
      geoStatus: destination.geoStatus,
      ...(destination.geo ? { geoLabel: destination.geo.label } : {}),
      id: destination.id,
      name: destination.name,
    })),
    endDate: trip.endDate ?? null,
    estimate,
    icon: trip.icon,
    id: trip.id,
    ...(trip.idea ? { idea: { ...trip.idea, estimate } } : {}),
    name: trip.name,
    notes: trip.notes,
    owner: { id: trip.ownerId, type: trip.owner },
    readOnly: trip.readOnly,
    startDate: trip.startDate ?? null,
    status: trip.status,
    ...(trip.suggestedStatus ? { suggestedStatus: trip.suggestedStatus } : {}),
    travelers: trip.travelers.map((traveler) => ({
      ...(traveler.formerMember ? { formerMember: true as const } : {}),
      id: traveler.id,
      kind: traveler.kind as TripTravelerKind,
      name: traveler.name,
      ...(traveler.userId ? { userId: traveler.userId } : {}),
    })),
    travelMode: travelModeOf(trip, userId, trip.readOnly),
  };
}
function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

// Spec 143: the API only resolves who the caller is, which owners they read and who may travel; the rules live in the
// use cases.
@Injectable()
export class TripService {
  constructor(
    private readonly listTripsUseCase: ListTripsUseCase,
    private readonly getTripByIdUseCase: GetTripByIdUseCase,
    private readonly createTripUseCase: CreateTripUseCase,
    private readonly updateTripUseCase: UpdateTripUseCase,
    private readonly deleteTripUseCase: DeleteTripUseCase,
    private readonly getGuestSuggestionsUseCase: GetGuestSuggestionsUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly getFamilyMembersUseCase: GetFamilyMembersUseCase,
    private readonly getCategoryIconsUseCase: GetCategoryIconsUseCase,
    private readonly countTripRowsUseCase: CountTripRowsUseCase,
    private readonly getActiveTravelModeTripsUseCase: GetActiveTravelModeTripsUseCase,
    private readonly tripWalletValuationService: TripWalletValuationService,
    private readonly setTravelModeUseCase: SetTravelModeUseCase,
    private readonly tripBudgetService: TripBudgetService,
    private readonly attachmentFilesService: AttachmentFilesService,
    private readonly resolveDestinationGeoUseCase: ResolveDestinationGeoUseCase,
    private readonly redistributeTravelerSharesUseCase: RedistributeTravelerSharesUseCase,
    private readonly tripSettlementService: TripSettlementService,
  ) {}

  async create(userId: string, body: Body, today = utcToday()): Promise<TripItemApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const trip = await this.createTripUseCase.execute({
      ...body,
      accessibleOwners,
      iconCatalog: await this.iconCatalog(body.icon),
      memberUserIds: await this.memberUserIds(userId, accessibleOwners, body),
      today,
      userId,
    } as never);

    return { item: toTripOutput(trip, userId) };
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.tripSettlementService.releaseTripRows(userId, id);

    const { storageKeys } = await this.deleteTripUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });

    // Spec 152 FR 18: the attachment files of its bookings go after the commit.
    this.attachmentFilesService.removeAfterCommit(storageKeys);
  }

  async get(userId: string, id: string, today = utcToday()): Promise<TripItemApiType> {
    const trip = await this.getTripByIdUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      today,
    });
    const linkedCount = await this.countTripRowsUseCase.execute({ tripId: trip.id });

    return { item: { ...toTripOutput(trip, userId), linkedCount } };
  }

  // Spec 145 FR 4: the trips whose travel mode is on for the caller (the finance forms default to the first).
  async getTravelMode(userId: string): Promise<TravelModeApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const active = await this.getActiveTravelModeTripsUseCase.execute({ accessibleOwners, userId });
    const current = active.trips.find((trip) => trip.id === active.defaultTripId);

    return {
      ...active,
      walletAccountIds: current
        ? await this.tripWalletValuationService.accountIdsOf(accessibleOwners, current)
        : [],
    };
  }

  // Spec 145 FR 2: turn the caller's mode on a trip off or on.
  async getGuestSuggestions(userId: string, ownerId: string, q?: string): Promise<GuestsApiType> {
    return {
      items: await this.getGuestSuggestionsUseCase.execute({
        accessibleOwners: await this.getAccessibleOwners(userId),
        ownerId,
        q,
      }),
    };
  }

  async list(
    userId: string,
    query: {
      cursor?: string;
      group: TripGroup;
      includeCancelled: boolean;
      ownerId?: string;
      today?: string;
    },
  ): Promise<TripsApiType> {
    const result = await this.listTripsUseCase.execute({
      ...query,
      accessibleOwners: await this.getAccessibleOwners(userId),
      today: query.today ?? utcToday(),
    });

    return { ...result, items: result.items.map((trip) => toTripOutput(trip, userId)) };
  }

  // Spec 158 FR 5: after the commit of a create or an update, the PENDING destinations get their weather city and the
  // trip is read again. A failed lookup leaves them PENDING (the next weather read resolves them): the trip write
  // itself never fails because of the weather.
  async setTravelMode(userId: string, id: string, enabled: boolean): Promise<void> {
    await this.setTravelModeUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      enabled,
      id,
      userId,
    });
  }

  async update(
    userId: string,
    id: string,
    body: Body,
    today = utcToday(),
  ): Promise<TripItemApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    // The trip says which owner "who may travel" is about when the body does not move it.
    const current = await this.getTripByIdUseCase.execute({ accessibleOwners, id, today });
    const target =
      body.ownerType === undefined ? { ownerId: current.ownerId, ownerType: current.owner } : body;
    // Spec 146 FR 6: a move to a family keeps only the budget lines its categories can serve.
    const keepBudgetCategoryIds =
      body.ownerType === OwnerType.FAMILY && current.owner === OwnerType.USER
        ? await this.tripBudgetService.keptCategoriesForMove(
            accessibleOwners,
            id,
            body.ownerId as string,
          )
        : undefined;
    await this.redistributeShares(accessibleOwners, id, body);

    const trip = await this.updateTripUseCase.execute({
      ...body,
      accessibleOwners,
      // Spec 164 FR 18: counted inside the trip lock when the trip goes back to an idea.
      countExpenseRows: async (tripId: string) => this.countTripRowsUseCase.execute({ tripId }),
      iconCatalog: await this.iconCatalog(body.icon),
      id,
      keepBudgetCategoryIds,
      memberUserIds: await this.memberUserIds(userId, accessibleOwners, target),
      today,
    } as never);

    return { item: toTripOutput(trip, userId) };
  }

  // Spec 159 FR 27: removing a traveler who is in a share or paid a guest expense answers 409 until the client resends
  // with `redistributeShares: true`; their parts then leave every share before the trip is saved.
  private async redistributeShares(
    accessibleOwners: OwnerAccess[],
    id: string,
    body: Body,
  ): Promise<void> {
    if (!Array.isArray(body.travelers)) {
      return;
    }

    const result = await this.redistributeTravelerSharesUseCase.execute({
      accessibleOwners,
      confirm: body.redistributeShares === true,
      travelers: body.travelers as never,
      tripId: id,
    });

    if (!result.redistributed) {
      throw new ConflictException({
        code: 'TRAVELER_HAS_SHARES',
        message: 'A traveler you are removing is part of the split',
        statusCode: 409,
        travelers: result.conflicts,
      });
    }
  }

  async withResolvedGeo(
    userId: string,
    response: TripItemApiType,
    language: 'en' | 'pt',
    today = utcToday(),
  ): Promise<TripItemApiType> {
    // Spec 164 FR 24: an idea never calls the weather provider; its destinations stay PENDING until it is planned.
    if (response.item.status === TripStatus.IDEA) {
      return response;
    }

    const destinationIds = response.item.destinations
      .filter((destination) => destination.geoStatus === 'PENDING')
      .map((destination) => destination.id);

    if (destinationIds.length === 0) {
      return response;
    }

    try {
      await this.resolveDestinationGeoUseCase.execute({ destinationIds, language });

      const trip = await this.getTripByIdUseCase.execute({
        accessibleOwners: await this.getAccessibleOwners(userId),
        id: response.item.id,
        today,
      });

      return { item: toTripOutput(trip, userId) };
    } catch {
      return response;
    }
  }

  // Resolved on every request: the caller plus every family they own or joined (archived ones included).
  private async getAccessibleOwners(userId: string): Promise<OwnerAccess[]> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);

    return [
      { owner: OwnerType.USER, ownerId: userId },
      ...families.map(({ archived, familyId }) => ({
        archived,
        owner: OwnerType.FAMILY,
        ownerId: familyId,
      })),
    ];
  }

  // FR 1: an icon is checked against the shared catalog only when the request sends one.
  private async iconCatalog(icon: unknown): Promise<string[] | undefined> {
    if (typeof icon !== 'string') {
      return undefined;
    }

    const icons = await this.getCategoryIconsUseCase.execute({});

    return icons.map((entry) => entry.name);
  }

  // Section 4: a personal trip travels with its owner only; a family trip with the accepted members of the family.
  private async memberUserIds(
    userId: string,
    accessibleOwners: OwnerAccess[],
    target: Body,
  ): Promise<string[]> {
    if (target.ownerType !== OwnerType.FAMILY || typeof target.ownerId !== 'string') {
      return [userId];
    }

    const familyId = target.ownerId;

    if (!accessibleOwners.some((access) => access.ownerId === familyId)) {
      return [];
    }

    try {
      const members = await this.getFamilyMembersUseCase.execute({ familyId, userId });

      return members.flatMap((member) =>
        member.status === FamilyMemberStatus.JOINED && member.userId ? [member.userId] : [],
      );
    } catch {
      return [];
    }
  }
}
