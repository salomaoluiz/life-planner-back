-- Spec 168: the GOAL inbox source, the TRANSFER and CONTRIBUTION inbox kinds and the GOAL activity entity. Additive, in their own migration (enum values).
ALTER TYPE "FinanceInboxSource" ADD VALUE 'GOAL';
ALTER TYPE "FinanceInboxKind" ADD VALUE 'TRANSFER';
ALTER TYPE "FinanceInboxKind" ADD VALUE 'CONTRIBUTION';
ALTER TYPE "ActivityEntityType" ADD VALUE 'GOAL';
