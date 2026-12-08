import { TripItineraryItemEntity } from '@travel/domain/entity/TripItineraryItemEntity';
import { TripBookingEvent, TripItineraryItemKind } from '@travel/domain/enum';
import { ITripBookingRepository, ITripItineraryRepository } from '@travel/domain/repository';
import { itineraryEvents } from '@travel/domain/service/BookingEvents';
import { insertAt, placeByTime } from '@travel/domain/service/ItineraryOrder';

interface Desired {
  bookingId: string;
  day: string;
  event: TripBookingEvent;
  startTime: null | string;
}

function keyOf(bookingId: null | string, event: null | TripBookingEvent): string {
  return `${bookingId}:${event}`;
}

// Spec 151 FR 17: keeps the BOOKING items of the itinerary equal to the events of the bookings that fall inside the
// trip dates. Items whose day or time changed are moved and placed by time; the others keep the user's order. Must run
// inside the lock of the trip (`withTripLock`). Booking items do not count in the 150 limits.
export async function syncBookingItinerary(
  repos: { bookings: ITripBookingRepository; itinerary: ITripItineraryRepository },
  trip: { endDate: string; id: string; startDate: string },
  creatorId: null | string,
): Promise<void> {
  const [bookings, items] = await Promise.all([
    repos.bookings.listByTrip(trip.id),
    repos.itinerary.listItems(trip.id),
  ]);
  const desired = new Map<string, Desired>();

  bookings.forEach((booking) =>
    itineraryEvents(booking, trip.startDate, trip.endDate).forEach((event) =>
      desired.set(keyOf(booking.id, event.event), {
        bookingId: booking.id,
        day: event.date,
        event: event.event,
        startTime: event.time,
      }),
    ),
  );

  const existing = new Map<string, TripItineraryItemEntity>();

  items
    .filter((item) => item.kind === TripItineraryItemKind.BOOKING)
    .forEach((item) => existing.set(keyOf(item.bookingId, item.bookingEvent), item));

  const touchedDays = new Set<string>();
  const toPlace = new Set<string>();
  const toDelete: string[] = [];

  existing.forEach((item, key) => {
    if (!desired.has(key)) {
      toDelete.push(item.id);
      touchedDays.add(item.day);
    }
  });
  await repos.itinerary.deleteItems(toDelete);

  for (const [key, want] of desired) {
    const current = existing.get(key);

    if (!current) {
      const created = await repos.itinerary.createBookingItem(
        trip.id,
        {
          bookingEvent: want.event,
          bookingId: want.bookingId,
          day: want.day,
          startTime: want.startTime,
        },
        creatorId,
      );

      toPlace.add(created.id);
      touchedDays.add(want.day);
    } else if (current.day !== want.day || current.startTime !== want.startTime) {
      await repos.itinerary.moveBookingItem(current.id, want.day, want.startTime);
      toPlace.add(current.id);
      touchedDays.add(current.day);
      touchedDays.add(want.day);
    }
  }
  if (touchedDays.size === 0) {
    return;
  }

  const fresh = await repos.itinerary.listItems(trip.id);
  const order: string[] = [];

  [...touchedDays].sort().forEach((day) => {
    const inDay = fresh.filter((item) => item.day === day).sort((a, b) => a.position - b.position);
    let ids = inDay.filter((item) => !toPlace.has(item.id));

    inDay
      .filter((item) => toPlace.has(item.id))
      .forEach((item) => {
        const at = placeByTime(ids, item.startTime, ids.length);
        const next = insertAt(
          ids.map((entry) => entry.id),
          item.id,
          at,
        );

        ids = next.map((id) => inDay.find((entry) => entry.id === id) ?? item);
      });
    order.push(...ids.map((item) => item.id));
  });
  await repos.itinerary.setOrder(order);
}
