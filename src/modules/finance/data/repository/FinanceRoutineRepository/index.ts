import { Inject, Injectable } from '@nestjs/common';

import { toCalendarDate } from '@finance/data/datasource/mapper/CalendarDate';
import {
  IFinanceRoutineDatasource,
  RoutineLinkRefs,
} from '@finance/data/repository/datasource/IFinanceRoutineDatasource';
import {
  IFinanceRoutineExpenseDatasource,
  RoutineCandidateRecord,
  RoutineRowPageRecord,
} from '@finance/data/repository/datasource/IFinanceRoutineExpenseDatasource';
import {
  RoutineExpenseRow,
  RoutineForeignRow,
  RoutineGroupInfo,
  RoutineGroupRef,
  RoutineGroupType,
  RoutineLinkCandidate,
  RoutineRow,
  RoutineTotalsBucket,
  RoutineUnlinkScope,
} from '@finance/domain/entity/RoutineLink';
import {
  FindRoutineCandidatesParams,
  FindRoutineRowsPageParams,
  FindRoutineSuggestionsParams,
  FindRoutineTotalsParams,
  IFinanceRoutineRepository,
} from '@finance/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

function groupOf(record: RoutineRowPageRecord): { groupId: string; groupType: RoutineGroupType } {
  if (record.split_id) {
    return { groupId: record.split_id, groupType: RoutineGroupType.SPLIT };
  }
  if (record.installment_plan_id) {
    return { groupId: record.installment_plan_id, groupType: RoutineGroupType.INSTALLMENT_PLAN };
  }
  if (record.recurrence_id) {
    return { groupId: record.recurrence_id, groupType: RoutineGroupType.RECURRENCE };
  }

  return { groupId: record.id, groupType: RoutineGroupType.SINGLE };
}
function toCandidate(record: RoutineCandidateRecord): RoutineLinkCandidate {
  return {
    ...(record.category_id ? { categoryId: record.category_id } : {}),
    currency: record.currency,
    ...(record.current_routine_id && record.current_routine_name
      ? { currentRoutine: { id: record.current_routine_id, name: record.current_routine_name } }
      : {}),
    date: toCalendarDate(record.d),
    description: record.description,
    ...(record.frequency_unit && record.frequency_interval
      ? { frequency: { interval: record.frequency_interval, unit: record.frequency_unit } }
      : {}),
    groupId: record.group_id,
    groupType: RoutineGroupType[record.group_type as keyof typeof RoutineGroupType],
    ...(record.installment_count ? { installmentCount: record.installment_count } : {}),
    kind: record.kind === 'INCOME' ? 'INCOME' : 'EXPENSE',
    owner: OwnerType[record.owner],
    ownerId: record.owner_id,
    ...(record.projected ? { projected: true } : {}),
    ...(record.source_name ? { sourceName: record.source_name } : {}),
    value: record.value,
  };
}
function toExpenseRow(record: RoutineRowPageRecord): RoutineExpenseRow {
  const { groupId, groupType } = groupOf(record);

  return {
    categoryId: record.category_id,
    currency: record.currency,
    date: toCalendarDate(record.d),
    description: record.description,
    groupId,
    groupType,
    id: record.id,
    ...(record.installment_plan_id &&
    record.installment_number !== null &&
    record.installment_count !== null
      ? { installment: { count: record.installment_count, number: record.installment_number } }
      : {}),
    isCardRow: record.is_card_row,
    kind: record.kind === 'INCOME' ? 'INCOME' : 'EXPENSE',
    ...(record.recurrence_id && record.occurrence_number !== null
      ? { occurrence: { number: record.occurrence_number } }
      : {}),
    owner: OwnerType[record.owner],
    ownerId: record.owner_id,
    paid: record.paid === true,
    projected: record.projected,
    ...(record.source_name ? { sourceName: record.source_name } : {}),
    taskId: record.routine_task_id,
    value: record.value,
  };
}
function toRefs(refs: RoutineGroupRef[]): RoutineLinkRefs[] {
  return refs.map((ref) => ({ group_id: ref.groupId, group_type: ref.groupType }));
}

@Injectable()
export class FinanceRoutineRepository implements IFinanceRoutineRepository {
  constructor(
    @Inject('IFinanceRoutineDatasource')
    private readonly routineDatasource: IFinanceRoutineDatasource,
    @Inject('IFinanceRoutineExpenseDatasource')
    private readonly expenseDatasource: IFinanceRoutineExpenseDatasource,
  ) {}

  async countRows(routineId: string): Promise<{ byTask: Map<string, number>; total: number }> {
    const groups = await this.routineDatasource.countRows(routineId);
    const byTask = new Map<string, number>();
    let total = 0;

    for (const group of groups) {
      total += group.count;
      if (group.task_id) {
        byTask.set(group.task_id, group.count);
      }
    }

    return { byTask, total };
  }

  async findCandidates(params: FindRoutineCandidatesParams): Promise<RoutineLinkCandidate[]> {
    return (await this.expenseDatasource.findCandidates(params)).map(toCandidate);
  }

  async findGroups(refs: RoutineGroupRef[]): Promise<RoutineGroupInfo[]> {
    const records = await this.routineDatasource.findGroups(toRefs(refs));

    return records.map((record) => ({
      externallyLocked: record.external_lock,
      groupId: record.group_id,
      groupType: RoutineGroupType[record.group_type as keyof typeof RoutineGroupType],
      managed: record.managed,
      owner: OwnerType[record.owner],
      ownerId: record.owner_id,
      routineId: record.routine_id,
      ...(record.routine_name ? { routineName: record.routine_name } : {}),
      stockPurchase: record.stock_purchase,
      systemRow: record.system_row,
      transfer: record.transfer,
    }));
  }

  async findRowById(routineId: string, rowId: string): Promise<null | RoutineRow> {
    const record = await this.routineDatasource.findRowById(routineId, rowId);

    return record
      ? {
          id: record.id,
          installmentNumber: record.installment_number,
          installmentPlanId: record.installment_plan_id,
          occurrenceNumber: record.occurrence_number,
          owner: OwnerType[record.owner],
          ownerId: record.owner_id,
          recurrenceId: record.recurrence_id,
          routineId: record.routine_id,
          routineTaskId: record.routine_task_id,
          splitId: record.split_id,
        }
      : null;
  }

  async findRowsPage(params: FindRoutineRowsPageParams): Promise<RoutineExpenseRow[]> {
    return (await this.expenseDatasource.findRowsPage(params)).map(toExpenseRow);
  }

  async findSuggestions(params: FindRoutineSuggestionsParams): Promise<RoutineLinkCandidate[]> {
    return (await this.expenseDatasource.findSuggestions(params)).map(toCandidate);
  }

  async findTotals(
    params: FindRoutineTotalsParams,
  ): Promise<{ buckets: RoutineTotalsBucket[]; foreign: RoutineForeignRow[] }> {
    const records = await this.expenseDatasource.findTotals(params);
    const buckets: RoutineTotalsBucket[] = [];
    const foreign: RoutineForeignRow[] = [];

    for (const record of records) {
      if (record.row_kind === 'F' && record.d && record.currency) {
        foreign.push({
          currency: record.currency,
          date: toCalendarDate(record.d),
          happened: record.happened,
          month: record.month,
          planned: !record.happened,
          signed: Number(record.signed),
          taskId: record.task_id,
        });
      } else {
        buckets.push({
          count: Number(record.cnt),
          happened: record.happened,
          month: record.month,
          signed: Number(record.signed),
          taskId: record.task_id,
        });
      }
    }

    return { buckets, foreign };
  }

  async linkGroups(
    routineId: string,
    taskId: null | string,
    refs: RoutineGroupRef[],
  ): Promise<{ linked: number; moved: number }> {
    return this.routineDatasource.linkGroups(routineId, taskId, toRefs(refs));
  }

  async unlinkRow(routineId: string, rowId: string, scope: RoutineUnlinkScope): Promise<void> {
    await this.routineDatasource.unlinkRow(routineId, rowId, scope);
  }

  async unlinkUserFromFamilyRoutines(userId: string, familyId: string): Promise<number> {
    return this.routineDatasource.unlinkUserFromFamilyRoutines(userId, familyId);
  }

  async updateRowTask(
    routineId: string,
    rowId: string,
    taskId: null | string,
    scope: RoutineUnlinkScope,
  ): Promise<number> {
    return this.routineDatasource.updateRowTask(routineId, rowId, taskId, scope);
  }
}
