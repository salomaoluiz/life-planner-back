import { Inject, Injectable } from '@nestjs/common';

import { toCalendarDate } from '@finance/data/datasource/mapper/CalendarDate';
import {
  IFinanceRoutineDatasource,
  RoutineLinkRefs,
} from '@finance/data/repository/datasource/IFinanceRoutineDatasource';
import {
  IFinanceRoutineExpenseDatasource,
  RoutineCandidateRecord,
} from '@finance/data/repository/datasource/IFinanceRoutineExpenseDatasource';
import {
  RoutineGroupInfo,
  RoutineGroupRef,
  RoutineGroupType,
  RoutineLinkCandidate,
  RoutineRow,
  RoutineUnlinkScope,
} from '@finance/domain/entity/RoutineLink';
import {
  FindRoutineCandidatesParams,
  FindRoutineSuggestionsParams,
  IFinanceRoutineRepository,
} from '@finance/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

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

  async findCandidates(params: FindRoutineCandidatesParams): Promise<RoutineLinkCandidate[]> {
    return (await this.expenseDatasource.findCandidates(params)).map(toCandidate);
  }

  async findGroups(refs: RoutineGroupRef[]): Promise<RoutineGroupInfo[]> {
    const records = await this.routineDatasource.findGroups(toRefs(refs));

    return records.map((record) => ({
      externallyLocked: record.external_lock,
      groupId: record.group_id,
      groupType: RoutineGroupType[record.group_type as keyof typeof RoutineGroupType],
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

  async findSuggestions(params: FindRoutineSuggestionsParams): Promise<RoutineLinkCandidate[]> {
    return (await this.expenseDatasource.findSuggestions(params)).map(toCandidate);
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

  async updateRowTask(
    routineId: string,
    rowId: string,
    taskId: null | string,
    scope: RoutineUnlinkScope,
  ): Promise<number> {
    return this.routineDatasource.updateRowTask(routineId, rowId, taskId, scope);
  }
}
