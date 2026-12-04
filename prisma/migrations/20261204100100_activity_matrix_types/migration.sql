-- Spec 142: history entries of an analysis group and of the groups of an asset.
ALTER TYPE "ActivityEntityType" ADD VALUE 'INVESTMENT_ANALYSIS_GROUP';
ALTER TYPE "ActivityEntityType" ADD VALUE 'INVESTMENT_ASSET_ANALYSIS_GROUPS';
