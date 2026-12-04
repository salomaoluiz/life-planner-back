import { Injectable } from '@nestjs/common';

import {
  GuestsApiType,
  TripApiType,
  TripItemApiType,
  TripsApiType,
} from '@api/travel/v1/dto/trip.dto';
import { GetFamilyMembersUseCase } from '@family/application/use-case/GetFamilyMembersUseCase';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { FamilyMemberStatus } from '@family/domain/enum';
import { CountTripRowsUseCase } from '@finance/application/use-case/CountTripRowsUseCase';
import { GetCategoryIconsUseCase } from '@finance/application/use-case/GetCategoryIconsUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { CreateTripUseCase } from '@travel/application/use-case/CreateTripUseCase';
import { DeleteTripUseCase } from '@travel/application/use-case/DeleteTripUseCase';
import { GetGuestSuggestionsUseCase } from '@travel/application/use-case/GetGuestSuggestionsUseCase';
import { GetTripByIdUseCase } from '@travel/application/use-case/GetTripByIdUseCase';
import { ListTripsUseCase } from '@travel/application/use-case/ListTripsUseCase';
import { UpdateTripUseCase } from '@travel/application/use-case/UpdateTripUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripView } from '@travel/domain/entity/TripEntity';
import { TripGroup, TripTravelerKind } from '@travel/domain/enum';

type Body = Record<string, unknown>;

function toTripOutput(trip: TripView): TripApiType {
  return {
    color: trip.color,
    ...(trip.currency ? { currency: trip.currency } : {}),
    destinations: trip.destinations,
    endDate: trip.endDate,
    icon: trip.icon,
    id: trip.id,
    name: trip.name,
    owner: { id: trip.ownerId, type: trip.owner },
    readOnly: trip.readOnly,
    startDate: trip.startDate,
    status: trip.status,
    ...(trip.suggestedStatus ? { suggestedStatus: trip.suggestedStatus } : {}),
    travelers: trip.travelers.map((traveler) => ({
      ...(traveler.formerMember ? { formerMember: true as const } : {}),
      id: traveler.id,
      kind: traveler.kind as TripTravelerKind,
      name: traveler.name,
      ...(traveler.userId ? { userId: traveler.userId } : {}),
    })),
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

    return { item: toTripOutput(trip) };
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.deleteTripUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });
  }

  async get(userId: string, id: string, today = utcToday()): Promise<TripItemApiType> {
    const trip = await this.getTripByIdUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      today,
    });
    const linkedCount = await this.countTripRowsUseCase.execute({ tripId: trip.id });

    return { item: { ...toTripOutput(trip), linkedCount } };
  }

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

    return { ...result, items: result.items.map(toTripOutput) };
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
    const trip = await this.updateTripUseCase.execute({
      ...body,
      accessibleOwners,
      iconCatalog: await this.iconCatalog(body.icon),
      id,
      memberUserIds: await this.memberUserIds(userId, accessibleOwners, target),
      today,
    } as never);

    return { item: toTripOutput(trip) };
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
