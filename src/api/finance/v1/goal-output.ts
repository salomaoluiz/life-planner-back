import { GoalDetailApi, GoalSummaryApi } from '@api/finance/v1/dto/goal.dto';
import { GoalView } from '@finance/application/service/GoalState';
import { Overlap } from '@finance/domain/service/GoalSavings';
import { monthsLeftBetween, percentBpOf } from '@shared/domain/service/SavingsMath';

// Spec 168 §7: a goal that no longer asks for money this month has no `current` block.
const NO_CURRENT = ['DONE', 'NO_SOURCE', 'OVERDUE'];

export function toGoalDetail(view: GoalView, overlaps: Overlap[]): GoalDetailApi {
  return { ...toGoalSummary(view), notes: view.goal.notes, overlaps };
}
export function toGoalSummary(view: GoalView): GoalSummaryApi {
  const { goal } = view;
  const asking = goal.archivedAt === null && !NO_CURRENT.includes(view.state);

  return {
    archived: goal.archivedAt !== null,
    color: goal.color,
    current: asking
      ? {
          cameIn: view.cameIn,
          item: view.item ? { id: view.item.id, status: view.item.status } : null,
          left: view.left,
          month: view.month,
          needed: view.needed,
          skipped: view.skipped,
        }
      : null,
    deadlineMonth: goal.deadlineMonth,
    ...(view.doneMonth ? { doneMonth: view.doneMonth } : {}),
    icon: goal.icon,
    id: goal.id,
    itemDay: goal.itemDay,
    left: Math.max(0, goal.target - view.saved),
    monthsLeft:
      goal.deadlineMonth < view.month ? 0 : monthsLeftBetween(view.month, goal.deadlineMonth),
    name: goal.name,
    originAccountId: goal.originAccountId,
    owner: goal.owner,
    ownerId: goal.ownerId,
    percentBp: percentBpOf(view.saved, goal.target),
    saved: view.saved,
    sources: view.sources.map((source) => ({
      ...(source.accountId ? { accountId: source.accountId } : {}),
      archived: source.archived,
      ...(source.assetId ? { assetId: source.assetId } : {}),
      cameIn: source.cameIn,
      ...(source.cap === null ? {} : { cap: source.cap }),
      counted: source.counted,
      id: source.id,
      kind: source.kind,
      ...(source.kind === 'ACCOUNT' ? { mode: source.mode } : {}),
      name: source.name,
      rateMissing: source.rateMissing,
      value: source.value,
    })),
    state: view.state,
    target: goal.target,
  };
}
