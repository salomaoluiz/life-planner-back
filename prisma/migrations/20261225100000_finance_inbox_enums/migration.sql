-- Spec 165: finance inbox notice type and activity entity types. Additive.
ALTER TYPE "NotificationType" ADD VALUE 'FINANCE_INBOX';
ALTER TYPE "ActivityEntityType" ADD VALUE 'API_TOKEN';
ALTER TYPE "ActivityEntityType" ADD VALUE 'INBOX_ITEM';
