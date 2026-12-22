import { GoalMonthRow, GoalRow } from '@finance/data/repository/datasource/IFinanceGoalDatasource';
import GoalEntity from '@finance/domain/entity/GoalEntity';
import GoalMonthEntity from '@finance/domain/entity/GoalMonthEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

// Spec 168: snake_case rows -> entities (cents as numbers, months as `YYYY-MM`).
export class GoalMapper {
  static monthToDomain(raw: GoalMonthRow): GoalMonthEntity {
    return new GoalMonthEntity({
      cameIn: raw.came_in === null ? null : Number(raw.came_in),
      goalId: raw.goal_id,
      month: isoDate(raw.month).slice(0, 7),
      needed: Number(raw.needed),
      savedAtStart: Number(raw.saved_at_start),
      skipped: raw.skipped,
    });
  }

  static toDomain(raw: GoalRow): GoalEntity {
    return new GoalEntity({
      archivedAt: raw.archived_at,
      color: raw.color,
      createdAt: raw.created_at,
      createdBy: raw.created_by,
      currency: raw.currency,
      deadlineMonth: isoDate(raw.deadline_month).slice(0, 7),
      icon: raw.icon,
      id: raw.id,
      itemDay: raw.item_day,
      name: raw.name,
      notes: raw.notes,
      originAccountId: raw.origin_account_id,
      owner: OwnerType[raw.owner as keyof typeof OwnerType],
      ownerId: raw.owner_id,
      sources: raw.sources.map((source) => ({
        accountId: source.account_id,
        assetId: source.asset_id,
        baseline: source.baseline === null ? null : Number(source.baseline),
        baselineAt: source.baseline_at,
        cap: source.cap === null ? null : Number(source.cap),
        id: source.id,
        kind: source.kind,
        mode: source.mode,
        position: source.position,
      })),
      target: Number(raw.target),
      updatedAt: raw.updated_at,
    });
  }
}
