import { ConflictException, ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';
import { UpdateTripInput, UpdateTripSchema } from '@travel/application/dto/Trip';
import { syncBookingItinerary } from '@travel/application/service/BookingItinerarySync';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  toTripView,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { buildTripWrite, TripFields } from '@travel/application/service/TripWrite';
import { GetTripIdeaBlockersUseCase } from '@travel/application/use-case/GetTripIdeaBlockersUseCase';
import { hasOwnerAccess, OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { isPlannedTrip, TripEntity, TripView } from '@travel/domain/entity/TripEntity';
import { TripStatus } from '@travel/domain/enum';
import {
  ITripBookingRepository,
  ITripItineraryRepository,
  ITripRepository,
} from '@travel/domain/repository';
import { shiftDelta } from '@travel/domain/service/ItineraryDays';
import { statusChanged } from '@travel/domain/service/TripRules';

// Spec 143 FR 4-6, 9, 18 and section 4: any subset of the trip fields; the destinations and travelers replace in full;
// a personal trip may move to a family the caller belongs to, a family trip never moves.
// Spec 164: idea fields, planning an idea and going back to an idea (blockers checked and dates cleared under the
// trip row lock).
export class UpdateTripUseCase implements UseCaseWithParams<UpdateTripInput, TripView> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingRepository') private readonly bookings: ITripBookingRepository,
    @Inject('ITripItineraryRepository') private readonly itinerary: ITripItineraryRepository,
    @Inject(GetTripIdeaBlockersUseCase)
    private readonly ideaBlockers: GetTripIdeaBlockersUseCase,
  ) {}

  async execute(params: UpdateTripInput): Promise<TripView> {
    const input = validate(UpdateTripSchema, params);
    const current = await loadReadableTrip(this.trips, input.accessibleOwners, input.id);

    ensureOwnerWritable(input.accessibleOwners, current);

    const owner = this.targetOwner(input, current);
    const write = buildTripWrite({
      base: current,
      fields: { ...input, travelers: input.travelers } as TripFields,
      memberIds: input.memberUserIds,
      owner,
    });
    const shift =
      input.shiftItinerary &&
      isPlannedTrip(current) &&
      write.startDate !== null &&
      write.endDate !== null
        ? shiftDelta(current, { endDate: write.endDate, startDate: write.startDate })
        : undefined;

    if (shift === null) {
      throw tripRefusal(
        'ITINERARY_SHIFT_INVALID',
        'The itinerary only moves when the trip keeps its length',
      );
    }

    const moved = owner.owner !== current.owner || owner.ownerId !== current.ownerId;
    const backToIdea = current.status !== TripStatus.IDEA && write.status === TripStatus.IDEA;
    const update = async (): Promise<TripEntity> =>
      this.trips.update(
        input.id,
        shift ? { ...write, shiftItineraryDays: shift } : write,
        statusChanged(current, write.status),
        moved ? (input.keepBudgetCategoryIds ?? []) : undefined,
      );
    const datesChanged =
      (write.startDate ?? undefined) !== current.startDate ||
      (write.endDate ?? undefined) !== current.endDate;
    // Spec 164 FR 18: the blocker check and the dates clear run in ONE transaction under the trip row lock, so no
    // dated row can sneak in before the trip becomes an idea. The API passes the finance row count callback.
    const performUpdate = async (): Promise<TripEntity> => {
      if (backToIdea) {
        const expenses = input.countExpenseRows ? await input.countExpenseRows(current.id) : 0;
        const result = await this.ideaBlockers.execute({ expenses, tripId: current.id });

        if (result.total > 0) {
          throw new ConflictException({
            blockers: result.blockers,
            code: 'TRIP_HAS_DATED_DATA',
            message: 'This trip still has dated data',
            statusCode: 409,
          });
        }
      }

      return update();
    };
    // Spec 151 FR 17: booking items follow the booking dates, so a date change runs the sync in the same transaction.
    const trip =
      datesChanged || backToIdea
        ? await this.itinerary.withTripLock(current.id, async () => {
            const updated = await performUpdate();

            if (isPlannedTrip(updated) && datesChanged) {
              await syncBookingItinerary(
                { bookings: this.bookings, itinerary: this.itinerary },
                updated,
                null,
              );
            }

            return updated;
          })
        : await performUpdate();
    const placeCount =
      trip.status === TripStatus.IDEA
        ? (((await this.trips.countPlaces([trip.id])) ?? {})[trip.id] ?? 0)
        : 0;

    return toTripView(trip, input.accessibleOwners, input.today, placeCount);
  }

  private targetOwner(
    input: { accessibleOwners: OwnerAccess[]; ownerId?: string; ownerType?: OwnerType },
    current: { owner: OwnerType; ownerId: string },
  ) {
    const target = {
      owner: input.ownerType ?? current.owner,
      ownerId: input.ownerId ?? current.ownerId,
    };

    if (target.owner === current.owner && target.ownerId === current.ownerId) {
      return target;
    }
    if (current.owner !== OwnerType.USER || target.owner !== OwnerType.FAMILY) {
      throw tripRefusal(
        'TRIP_OWNER_CHANGE_NOT_ALLOWED',
        'Only a personal trip can move, and only to a family',
      );
    }
    if (!hasOwnerAccess(input.accessibleOwners, target)) {
      throw new ForbiddenException('You cannot write to this owner');
    }

    ensureOwnerWritable(input.accessibleOwners, target);

    return target;
  }
}
