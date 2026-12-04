-- Spec 144: history entries of linking rows to a trip.
ALTER TYPE "ActivityAction" ADD VALUE 'LINK';
ALTER TYPE "ActivityAction" ADD VALUE 'UNLINK';
