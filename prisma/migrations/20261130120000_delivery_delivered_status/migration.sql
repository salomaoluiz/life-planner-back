-- Spec 131: confirmed Web Push deliveries. Own migration: PostgreSQL can't use a new enum value in the transaction that adds it.
ALTER TYPE "DeliveryStatus" ADD VALUE 'DELIVERED';
