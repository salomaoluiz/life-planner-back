-- Spec 157: travel notice types, the REMINDER kind and the TRAVEL module. Additive.
ALTER TYPE "NotificationType" ADD VALUE 'TRAVEL_BOOKING';
ALTER TYPE "NotificationType" ADD VALUE 'TRAVEL_PREPARATION';
ALTER TYPE "NotificationType" ADD VALUE 'TRAVEL_STATUS';
ALTER TYPE "NotificationType" ADD VALUE 'TRAVEL_DAY_EXPENSES';
ALTER TYPE "NotificationType" ADD VALUE 'TRAVEL_BUDGET';
ALTER TYPE "NotificationKind" ADD VALUE 'REMINDER';
ALTER TYPE "NotificationModule" ADD VALUE 'TRAVEL';
