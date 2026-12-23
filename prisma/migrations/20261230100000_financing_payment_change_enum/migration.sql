-- Spec 171: the PAYMENT_CHANGE financing event kind. Additive, in its own migration (enum value).
ALTER TYPE "FinancingEventKind" ADD VALUE 'PAYMENT_CHANGE';
