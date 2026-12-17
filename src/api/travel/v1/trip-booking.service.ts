import { Injectable } from '@nestjs/common';

import { AttachmentFilesService } from '@api/travel/v1/attachment-files.service';
import {
  BookingPaymentsService,
  BookingPaymentsView,
} from '@api/travel/v1/booking-payments.service';
import {
  BookingApiType,
  BookingCandidatesApiType,
  BookingDetailApiType,
  BookingLinkedApiType,
  BookingsApiType,
  BookingWriteApiType,
} from '@api/travel/v1/dto/booking.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { FindBookingLinkCandidatesUseCase } from '@finance/application/use-case/FindBookingLinkCandidatesUseCase';
import { LinkRowsToBookingUseCase } from '@finance/application/use-case/LinkRowsToBookingUseCase';
import { UnlinkRowsFromBookingUseCase } from '@finance/application/use-case/UnlinkRowsFromBookingUseCase';
import { OwnerAccess as FinanceOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { TripGroupType } from '@finance/domain/entity/TripLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { requirePlanned } from '@travel/application/service/TripAccess';
import { CountBookingAttachmentsUseCase } from '@travel/application/use-case/CountBookingAttachmentsUseCase';
import { CreateTripBookingUseCase } from '@travel/application/use-case/CreateTripBookingUseCase';
import { DeleteTripBookingUseCase } from '@travel/application/use-case/DeleteTripBookingUseCase';
import { GetTripBookingsUseCase } from '@travel/application/use-case/GetTripBookingsUseCase';
import { GetTripBookingUseCase } from '@travel/application/use-case/GetTripBookingUseCase';
import { UpdateTripBookingUseCase } from '@travel/application/use-case/UpdateTripBookingUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripBookingKind, TripBookingStatus } from '@travel/domain/enum';
import { isOutsideTrip, itineraryEvents } from '@travel/domain/service/BookingEvents';
import { dayNumber } from '@travel/domain/service/ItineraryDays';

type Access = FinanceOwnerAccess & OwnerAccess;
type Body = Record<string, unknown>;

export function toBookingOutput(
  booking: TripBookingEntity,
  trip: TripEntity,
  payments: BookingPaymentsView | undefined,
  leftToPay: number | undefined,
  attachmentCount = 0,
): BookingApiType {
  const planned = requirePlanned(trip);
  const summary = payments?.summary;
  const days = [
    ...new Set(
      itineraryEvents(booking, planned.startDate, planned.endDate).map((event) =>
        dayNumber(planned.startDate, event.date),
      ),
    ),
  ];

  return {
    ...(booking.address ? { address: booking.address } : {}),
    ...(attachmentCount > 0 ? { attachmentCount } : {}),
    ...(booking.confirmationCode ? { confirmationCode: booking.confirmationCode } : {}),
    ...(booking.destinationId ? { destinationId: booking.destinationId } : {}),
    ...(booking.endDate
      ? {
          end: {
            date: booking.endDate,
            ...(booking.endTime ? { time: booking.endTime } : {}),
          },
        }
      : {}),
    ...(booking.flightNumber ? { flightNumber: booking.flightNumber } : {}),
    ...(booking.fromPlace ? { from: booking.fromPlace } : {}),
    id: booking.id,
    itineraryDays: days,
    kind: booking.kind,
    ...(booking.notes ? { notes: booking.notes } : {}),
    outsideTrip: isOutsideTrip(booking, planned.startDate, planned.endDate),
    payAtProperty: booking.payAtProperty,
    payments: {
      approx: summary?.approx ?? false,
      count: summary?.count ?? 0,
      ...(leftToPay === undefined ? {} : { leftToPay }),
      paid: summary?.paid ?? 0,
      scheduled: summary?.scheduled ?? 0,
    },
    ...(booking.phone ? { phone: booking.phone } : {}),
    start: {
      date: booking.startDate,
      ...(booking.startTime ? { time: booking.startTime } : {}),
    },
    status: booking.status,
    ...(booking.supplier ? { supplier: booking.supplier } : {}),
    title: booking.title,
    ...(booking.toPlace ? { to: booking.toPlace } : {}),
    ...(booking.totalAmount !== null && booking.currency
      ? { total: { amount: booking.totalAmount, currency: booking.currency } }
      : {}),
    travelers: booking.allTravelers ? { all: true } : { all: false, ids: booking.travelerIds },
    ...(booking.url ? { url: booking.url } : {}),
  };
}

function tripRef(trip: TripEntity) {
  const planned = requirePlanned(trip);

  return {
    endDate: planned.endDate,
    id: planned.id,
    owner: planned.owner,
    ownerId: planned.ownerId,
    startDate: planned.startDate,
  };
}
function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

// Spec 151: bookings of a trip. The API resolves who the caller is and aggregates travel (bookings) with finance
// (linked rows) and investment (rates); every rule lives in the use cases and the pure services.
@Injectable()
export class TripBookingService {
  constructor(
    private readonly getTripBookingsUseCase: GetTripBookingsUseCase,
    private readonly getTripBookingUseCase: GetTripBookingUseCase,
    private readonly createTripBookingUseCase: CreateTripBookingUseCase,
    private readonly updateTripBookingUseCase: UpdateTripBookingUseCase,
    private readonly deleteTripBookingUseCase: DeleteTripBookingUseCase,
    private readonly findBookingLinkCandidatesUseCase: FindBookingLinkCandidatesUseCase,
    private readonly linkRowsToBookingUseCase: LinkRowsToBookingUseCase,
    private readonly unlinkRowsFromBookingUseCase: UnlinkRowsFromBookingUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly bookingPaymentsService: BookingPaymentsService,
    private readonly countBookingAttachmentsUseCase: CountBookingAttachmentsUseCase,
    private readonly attachmentFilesService: AttachmentFilesService,
  ) {}

  async candidates(
    userId: string,
    bookingId: string,
    query: {
      cursor?: string;
      from?: string;
      q?: string;
      source: 'ALL' | 'FAMILY' | 'PERSONAL';
      to?: string;
    },
  ): Promise<BookingCandidatesApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { trip } = await this.getTripBookingUseCase.execute({ accessibleOwners, id: bookingId });
    const result = await this.findBookingLinkCandidatesUseCase.execute({
      ...query,
      accessibleOwners,
      actorUserId: userId,
      bookingId,
      trip: tripRef(trip),
    });

    return {
      items: result.items.map((item) => ({
        currency: item.currency,
        date: item.date,
        description: item.description,
        ...(item.frequency ? { frequency: item.frequency } : {}),
        groupId: item.groupId,
        groupType: item.groupType,
        inTrip: item.inTrip,
        ...(item.installmentCount ? { installmentCount: item.installmentCount } : {}),
        ...(item.projected ? { projected: true as const } : {}),
        ...(item.sourceName ? { sourceName: item.sourceName } : {}),
        value: item.value,
      })),
      nextCursor: result.nextCursor,
    };
  }

  async create(userId: string, tripId: string, body: Body): Promise<BookingWriteApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const created = await this.createTripBookingUseCase.execute({
      ...body,
      accessibleOwners,
      tripId,
      userId,
    } as never);
    const { trip } = await this.getTripBookingUseCase.execute({ accessibleOwners, id: created.id });

    return { item: toBookingOutput(created, trip, undefined, undefined) };
  }

  async delete(userId: string, id: string): Promise<void> {
    const { storageKeys } = await this.deleteTripBookingUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });

    // Spec 152 FR 18: the attachment files go after the commit.
    this.attachmentFilesService.removeAfterCommit(storageKeys);
  }

  private async getAccessibleOwners(userId: string): Promise<Access[]> {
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

  async getOne(userId: string, id: string, today = utcToday()): Promise<BookingDetailApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { booking, canWrite, trip } = await this.getTripBookingUseCase.execute({
      accessibleOwners,
      id,
    });
    const { payments } = await this.bookingPaymentsService.compute(
      userId,
      accessibleOwners,
      trip,
      [booking],
      today,
    );
    const view = payments.get(booking.id);
    const counts = await this.countBookingAttachmentsUseCase.execute({ bookingIds: [booking.id] });
    const names = new Map(
      trip.travelers.flatMap((traveler) =>
        traveler.userId ? [[traveler.userId, traveler.name]] : [],
      ),
    );
    const groups = new Map<string, BookingDetailApiType['payments'][number]>();

    for (const line of view?.lines ?? []) {
      const key = `${line.groupType}:${line.groupId}`;
      const known = groups.get(key);

      if (known) {
        known.value += line.value;
        known.valueInBooking += line.valueInBooking;
        known.approx = known.approx || line.approx;
        known.date = known.date < line.date ? known.date : line.date;
        if (line.state === 'SCHEDULED') {
          known.state = 'SCHEDULED';
        }
        continue;
      }
      groups.set(key, {
        approx: line.approx,
        canUnlink: !line.readOnly,
        currency: line.currency,
        date: line.date,
        description: line.description,
        groupId: line.groupId,
        groupType: line.groupType,
        ...(line.installmentCount ? { installmentCount: line.installmentCount } : {}),
        ...(line.owner === OwnerType.USER && names.has(line.ownerId)
          ? { payerName: names.get(line.ownerId) }
          : {}),
        ...(line.projected ? { projected: true as const } : {}),
        readOnly: line.readOnly,
        state: line.state,
        value: line.value,
        valueInBooking: line.valueInBooking,
      });
    }

    return {
      canWrite,
      item: toBookingOutput(
        booking,
        trip,
        view,
        view ? this.bookingPaymentsService.leftToPayOf(booking, view.summary) : undefined,
        counts[booking.id],
      ),
      payments: [...groups.values()].sort((a, b) => a.date.localeCompare(b.date)),
    };
  }

  async link(
    userId: string,
    bookingId: string,
    items: { groupId: string; groupType: TripGroupType }[],
  ): Promise<BookingLinkedApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { trip } = await this.getTripBookingUseCase.execute({ accessibleOwners, id: bookingId });

    return this.linkRowsToBookingUseCase.execute({
      accessibleOwners,
      actorUserId: userId,
      bookingId,
      items,
      trip: tripRef(trip),
    });
  }

  async list(
    userId: string,
    tripId: string,
    query: {
      kind?: TripBookingKind;
      status?: TripBookingStatus;
      summary?: boolean;
      today?: string;
    },
  ): Promise<BookingsApiType> {
    const today = query.today ?? utcToday();
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const result = await this.getTripBookingsUseCase.execute({
      accessibleOwners,
      id: tripId,
      kind: query.kind,
      status: query.status,
      summary: query.summary ?? false,
      today,
    });
    const { money, payments } = await this.bookingPaymentsService.compute(
      userId,
      accessibleOwners,
      result.trip,
      result.all,
      today,
    );
    const shown = query.summary ? result.preview : result.items;
    const counts = await this.countBookingAttachmentsUseCase.execute({
      bookingIds: shown.map((booking) => booking.id),
    });
    const toOutput = (booking: TripBookingEntity): BookingApiType => {
      const view = payments.get(booking.id);

      return toBookingOutput(
        booking,
        result.trip,
        view,
        view ? this.bookingPaymentsService.leftToPayOf(booking, view.summary) : undefined,
        counts[booking.id],
      );
    };
    const active = result.all.filter((booking) => booking.status !== TripBookingStatus.CANCELLED);
    function sum(pick: (value: typeof zeroMoney) => number): number {
      return active.reduce((total, booking) => total + pick(money.get(booking.id) ?? zeroMoney), 0);
    }

    return {
      canWrite: result.canWrite,
      ...(query.summary
        ? { preview: result.preview.map(toOutput) }
        : { items: result.items.map(toOutput) }),
      totals: {
        approx: active.some((booking) => money.get(booking.id)?.approx),
        count: result.all.length,
        leftToPayBrl: sum((value) => value.leftToPayBrl),
        paidBrl: sum((value) => value.paidBrl),
        payAtProperty: active.filter((booking) => booking.payAtProperty).length,
        toBook: result.all.filter((booking) => booking.status === TripBookingStatus.TO_BOOK).length,
        totalBrl: sum((value) => value.totalBrl),
      },
    };
  }

  async unlink(
    userId: string,
    bookingId: string,
    groupType: TripGroupType,
    groupId: string,
  ): Promise<void> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { trip } = await this.getTripBookingUseCase.execute({ accessibleOwners, id: bookingId });

    await this.unlinkRowsFromBookingUseCase.execute({
      accessibleOwners,
      actorUserId: userId,
      bookingId,
      groupId,
      groupType,
      trip: tripRef(trip),
    });
  }

  async update(userId: string, id: string, body: Body): Promise<BookingWriteApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);

    await this.updateTripBookingUseCase.execute({ ...body, accessibleOwners, id } as never);

    const { item } = await this.getOne(userId, id);

    return { item };
  }
}

const zeroMoney = { approx: false, leftToPayBrl: 0, paidBrl: 0, totalBrl: 0 };
