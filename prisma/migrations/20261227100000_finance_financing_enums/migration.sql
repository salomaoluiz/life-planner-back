-- Spec 167: the FINANCING inbox source and the FINANCING activity entity. Additive, in their own migration (enum values).
ALTER TYPE "FinanceInboxSource" ADD VALUE 'FINANCING';
ALTER TYPE "ActivityEntityType" ADD VALUE 'FINANCING';
