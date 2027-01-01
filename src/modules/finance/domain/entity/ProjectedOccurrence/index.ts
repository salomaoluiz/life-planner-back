import { TagRef } from '@finance/domain/entity/TagEntity';
import {
  TransactionAccountSummary,
  TransactionCardSummary,
  TransactionCategorySummary,
} from '@finance/domain/entity/TransactionEntity';
import { TransactionType } from '@finance/domain/enum';
import { CurrencyCode } from '@finance/domain/enum/Currency';
import { RecurrenceFrequency } from '@finance/domain/service/RecurrenceInterval';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// A future occurrence of a series, computed on read and never stored (spec 034 FR 8, FR 12).
export interface ProjectedOccurrence {
  account: null | TransactionAccountSummary;
  // Spec 098: an in side whose amount is not known yet (different currencies) projects with value 0.
  amountPending?: boolean;
  category: TransactionCategorySummary;
  creditCard: null | TransactionCardSummary;
  currency: CurrencyCode;
  date: string;
  description: string;
  frequency: RecurrenceFrequency;
  notes: null | string;
  // Planned payment day (`YYYY-MM-DD`) of that invoice: the day the list shows it; null for account series.
  invoiceListDate: null | string;
  // Spec 115 FR 22: set on an income projected by an investment income series (opens the series in the app).
  investment?: { assetId: string; seriesId: string };
  // `YYYY-MM` of the invoice by the card's CURRENT closing rule; null for account series.
  invoiceMonth: null | string;
  occurrenceCount: null | number;
  occurrenceNumber: number;
  owner: OwnerType;
  ownerId: string;
  // Spec 096: the series is projected, so is every occurrence.
  projected: boolean;
  recurrenceId: string;
  tags: TagRef[];
  // Spec 187: the routine and task of the series.
  routineId?: null | string;
  // Spec 188: the series is driven by the task (series-wide edits go through it).
  routineManaged?: boolean;
  routineTaskId?: null | string;
  // Spec 144: the trip of the series.
  tripId?: null | string;
  // Spec 098: set on the two sides of a transfer series occurrence.
  transferSide?: 'IN' | 'OUT';
  type: TransactionType;
  value: number;
}
