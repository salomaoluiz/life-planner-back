import { dateToDay, dayToDate } from '@investment/domain/service/ReviewSchedule';

// Spec 141 FR 18-19: the featured asset and the queue, over the agenda assets of ONE owner.
export interface ReviewAgendaItem {
  assetClass: string;
  assetId: string;
  enteredAgendaOn: null | string;
  lastReviewedOn: null | string;
  name: string;
  nextReviewOn: string;
  ticker: null | string;
}
export interface ReviewQueue {
  overdue: ReviewQueueItem[];
  today: ReviewQueueItem[];
  upcoming: ReviewQueueItem[];
}
export interface ReviewQueueItem {
  assetClass: string;
  assetId: string;
  lastReviewedOn: null | string;
  name: string;
  nextReviewOn: string;
  ticker: null | string;
}

const UPCOMING_DAYS = 30;
const NEVER = '9999-12-31';

// Negative = overdue.
export function daysUntilDue(nextReviewOn: string, today: string): number {
  return dateToDay(nextReviewOn) - dateToDay(today);
}

// FR 18: the oldest `coalesce(last review, agenda entry)`; ties by next date, then ticker/name.
export interface ReviewCounts {
  dueToday: number;
  neverReviewed: number;
  overdue: number;
  total: number;
}

export function buildQueue(items: ReviewAgendaItem[], today: string): ReviewQueue {
  const sorted = [...items].sort(
    (a, b) =>
      a.nextReviewOn.localeCompare(b.nextReviewOn) ||
      (a.ticker ?? a.name).localeCompare(b.ticker ?? b.name),
  );
  const limit = dayToDate(dateToDay(today) + UPCOMING_DAYS);

  return {
    overdue: sorted.filter((item) => item.nextReviewOn < today).map(toQueueItem),
    today: sorted.filter((item) => item.nextReviewOn === today).map(toQueueItem),
    upcoming: sorted
      .filter((item) => item.nextReviewOn > today && item.nextReviewOn <= limit)
      .map(toQueueItem),
  };
}
export function pickFeatured(items: ReviewAgendaItem[]): ReviewAgendaItem | undefined {
  function age(item: ReviewAgendaItem): string {
    return item.lastReviewedOn ?? item.enteredAgendaOn ?? NEVER;
  }

  return [...items].sort(
    (a, b) =>
      age(a).localeCompare(age(b)) ||
      a.nextReviewOn.localeCompare(b.nextReviewOn) ||
      (a.ticker ?? a.name).localeCompare(b.ticker ?? b.name),
  )[0];
}

function toQueueItem(item: ReviewAgendaItem): ReviewQueueItem {
  return {
    assetClass: item.assetClass,
    assetId: item.assetId,
    lastReviewedOn: item.lastReviewedOn,
    name: item.name,
    nextReviewOn: item.nextReviewOn,
    ticker: item.ticker,
  };
}

// FR 19: `total` counts every agenda asset.
export function countAgenda(
  items: Pick<ReviewAgendaItem, 'lastReviewedOn' | 'nextReviewOn'>[],
  today: string,
): ReviewCounts {
  return {
    dueToday: items.filter((item) => item.nextReviewOn === today).length,
    neverReviewed: items.filter((item) => item.lastReviewedOn === null).length,
    overdue: items.filter((item) => item.nextReviewOn < today).length,
    total: items.length,
  };
}
