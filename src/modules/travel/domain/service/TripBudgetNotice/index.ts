import { BudgetNoticeLevel } from '@travel/domain/entity/TripNoticeEntity';

const RANK: Record<BudgetNoticeLevel, number> = { OK: 0, OVER: 2, WARNING: 1 };

// Spec 157 FR 18: notify when the total state rises above the last notified one (OK < WARNING < OVER); the stored state
// follows the current one, so going back to OK (or no budget) resets it and a later crossing notifies again.
export function nextBudgetNotice(
  last: BudgetNoticeLevel | null,
  current: 'NONE' | BudgetNoticeLevel,
): { notify: 'OVER' | 'WARNING' | null; store: BudgetNoticeLevel | null } {
  const level: BudgetNoticeLevel = current === 'NONE' ? 'OK' : current;
  const before = last ?? 'OK';
  const store = level === before ? null : level;

  if (RANK[level] > RANK[before] && level !== 'OK') {
    return { notify: level, store };
  }

  return {
    notify: null,
    store: store === null || (last === null && level === 'OK') ? null : store,
  };
}
