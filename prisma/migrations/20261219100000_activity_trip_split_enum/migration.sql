-- Spec 159: activity history of trip shares, guest expenses and split groups (127 pattern). Additive.
ALTER TYPE "ActivityEntityType" ADD VALUE 'TRIP_EXPENSE_SHARE';
ALTER TYPE "ActivityEntityType" ADD VALUE 'TRIP_GUEST_EXPENSE';
ALTER TYPE "ActivityEntityType" ADD VALUE 'TRIP_SPLIT_GROUP';
