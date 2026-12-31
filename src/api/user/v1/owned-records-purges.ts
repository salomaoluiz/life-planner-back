import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Injection token for the "purge everything this owner holds" steps, one per owned module (same idea as
// FAMILY_OWNED_RECORDS_CHECKS). A new owned module appends its purge in UserAPIModule only. Each purge is idempotent
// and returns how many rows it deleted.
export const OWNED_RECORDS_PURGES = 'OWNED_RECORDS_PURGES';

export interface IOwnedRecordsPurge {
  execute(params: { owner: OwnerType; ownerId: string }): Promise<number>;
}
export interface OwnedRecordsPurgeEntry {
  module: string;
  purge: IOwnedRecordsPurge;
}

// Fix-11: the models each purge deletes directly (`deleteMany`/`delete` in its datasource). A new owned module adds its
// purge in UserAPIModule AND its models here; a new owned model of an existing module is added to its list. The
// coverage test (`scripts/owned-records-purges.coverage.test.ts`) fails for an owned model that is in none of: this map, a database cascade from a
// model that is (or from the user row), or `OWNED_MODELS_NOT_PURGED`.
export const PURGED_MODELS: Record<string, string[]> = {
  activity: ['ActivityEntry'],
  finance: [
    'FinanceGoal',
    'FinanceGoalMonth',
    'FinanceGoalSource',
    'FinanceInboxItem',
    'FinanceInboxVersion',
    'FinanceOwnerVersion',
    'FinancialAccount',
    'FinancialCategory',
    'FinancialCreditCard',
    'FinancialFinancing',
    'FinancialInstallmentPlan',
    'FinancialInstallmentPrepayment',
    'FinancialInvoicePayment',
    'FinancialRecurrence',
    'FinancialSplit',
    'FinancialTag',
    'FinancialTransaction',
    'FinancialTransfer',
    'InvestmentReinvestmentSettings',
  ],
  investment: [
    'InvestmentAllocationTarget',
    'InvestmentAnalysisGroup',
    'InvestmentAsset',
    'InvestmentContributionSettings',
    'InvestmentReviewSettings',
  ],
  notification: ['NotificationItem'],
  // Tasks (`RoutineTask`) and assignees (`RoutineTaskAssignee`) cascade from `Routine` by foreign key.
  routine: ['Routine'],
  // Spec 184: the template tasks (`RoutineTemplateTask`) cascade from `RoutineTemplate` by foreign key.
  'routine-templates': ['RoutineTemplate'],
  // Spec 185: the rooms and the record that says the default rooms were seeded (both owner/owner_id; tasks keep no FK to purge).
  'routine-rooms': ['RoutineRoom', 'RoutineRoomList'],
  stock: [
    'StockBrandBarcode',
    'StockCategory',
    'StockGroupDismissal',
    'StockItem',
    'StockLocation',
    'StockMarket',
    'StockPurchase',
    'StockShoppingList',
  ],
  travel: ['Trip'],
  'travel-checklist': ['TripChecklistTemplate'],
  'travel-packing': ['TripPackingTemplate'],
  'travel-places': ['TripPlaceCategory'],
};

// An owned model that no purge deletes, with the reason (empty today: add an entry only with a documented reason).
export const OWNED_MODELS_NOT_PURGED: Record<string, string> = {};
