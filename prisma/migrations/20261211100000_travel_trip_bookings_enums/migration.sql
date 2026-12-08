-- Spec 151: new enum values live in their own migration (a value added in a transaction cannot be used in it).
ALTER TYPE "TripItineraryItemKind" ADD VALUE 'BOOKING';
ALTER TYPE "ActivityEntityType" ADD VALUE 'TRIP_BOOKING';
