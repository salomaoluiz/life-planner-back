import { Injectable, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType, Prisma } from '@db/client';
import {
  IFinanceRoutineDatasource,
  RoutineGroupRecord,
  RoutineLinkRefs,
  RoutineRowRecord,
} from '@finance/data/repository/datasource/IFinanceRoutineDatasource';
import { Database } from '@shared/infra/db/Database';

// Transfer sides travel with their transfer (refused as TRANSFER); a split adjustment travels with its split.
const TRANSFER_KEYS = ['TRANSFER_OUT', 'TRANSFER_IN', 'TRANSFER_FEE'];
const GROUP_SYSTEM_KEYS = [...TRANSFER_KEYS, 'SPLIT_ADJUSTMENT'];

// The columns a link write touches. `routine_id` is absent on a task change (the routine stays).
interface HeaderRow {
  id: string;
  owner: OwnerType;
  owner_id: string;
  routine: { name: string } | null;
  routine_id: null | string;
}
interface LinkPatch {
  routine_id?: null | string;
  routine_task_id: null | string;
}

function idsOf(refs: RoutineLinkRefs[], type: string): string[] {
  return refs.filter((ref) => ref.group_type === type).map((ref) => ref.group_id);
}
function inList(column: string, ids: string[]): Prisma.Sql {
  return Prisma.sql`"${Prisma.raw(column)}" IN (${Prisma.join(ids)})`;
}

@Injectable()
export class FinanceRoutineDatasource implements IFinanceRoutineDatasource {
  constructor(private readonly db: Database) {}

  // One round of reads (one per kind of group) with the owners, the flags the refusals need and the routine now linked.
  async findGroups(refs: RoutineLinkRefs[]): Promise<RoutineGroupRecord[]> {
    const client = this.db.client;
    function header(group_type: string, row: HeaderRow): RoutineGroupRecord {
      return {
        external_lock: false,
        group_id: row.id,
        group_type,
        managed: false,
        owner: row.owner,
        owner_id: row.owner_id,
        routine_id: row.routine_id,
        routine_name: row.routine?.name ?? null,
        stock_purchase: false,
        system_row: false,
        transfer: false,
      };
    }
    const headerSelect = {
      id: true,
      owner: true,
      owner_id: true,
      routine: { select: { name: true } },
      routine_id: true,
    } as const;
    const singles = idsOf(refs, 'SINGLE');
    const plans = idsOf(refs, 'INSTALLMENT_PLAN');
    const series = idsOf(refs, 'RECURRENCE');
    const splits = idsOf(refs, 'SPLIT');
    const [rows, planRows, seriesRows, splitRows] = await Promise.all([
      singles.length
        ? client.financialTransaction.findMany({
            select: {
              category: { select: { system_key: true } },
              external_lock: true,
              ...headerSelect,
              installment_plan_id: true,
              recurrence_id: true,
              split_id: true,
              stock_purchase_id: true,
              transfer_id: true,
            },
            // A row of a plan, series or split is linked through its group, never alone.
            where: {
              id: { in: singles },
              installment_plan_id: null,
              recurrence_id: null,
              split_id: null,
            },
          })
        : [],
      plans.length
        ? client.financialInstallmentPlan.findMany({
            select: headerSelect,
            where: { id: { in: plans } },
          })
        : [],
      series.length
        ? client.financialRecurrence.findMany({
            select: { ...headerSelect, routine_managed: true, to_account_id: true },
            where: { id: { in: series } },
          })
        : [],
      splits.length
        ? client.financialSplit.findMany({
            select: { ...headerSelect, stock_purchase_id: true },
            where: { id: { in: splits } },
          })
        : [],
    ]);

    return [
      ...rows.map((row): RoutineGroupRecord => {
        const key = row.category.system_key;

        return {
          ...header('SINGLE', row),
          external_lock: row.external_lock !== null,
          stock_purchase: row.stock_purchase_id !== null,
          system_row: key !== null && !GROUP_SYSTEM_KEYS.includes(key),
          transfer: row.transfer_id !== null || (key !== null && TRANSFER_KEYS.includes(key)),
        };
      }),
      ...planRows.map((row) => header('INSTALLMENT_PLAN', row)),
      ...seriesRows.map(
        (row): RoutineGroupRecord => ({
          ...header('RECURRENCE', row),
          // Spec 188: a series a routine task drives is never offered, linked or re-tasked from here.
          managed: row.routine_managed,
          transfer: row.to_account_id !== null,
        }),
      ),
      ...splitRows.map(
        (row): RoutineGroupRecord => ({
          ...header('SPLIT', row),
          stock_purchase: row.stock_purchase_id !== null,
        }),
      ),
    ];
  }

  async findRowById(routineId: string, rowId: string): Promise<null | RoutineRowRecord> {
    return this.db.client.financialTransaction.findFirst({
      select: {
        id: true,
        installment_number: true,
        installment_plan_id: true,
        occurrence_number: true,
        owner: true,
        owner_id: true,
        recurrence_id: true,
        routine_id: true,
        routine_task_id: true,
        split_id: true,
      },
      where: { id: rowId, routine_id: routineId },
    }) as Promise<null | RoutineRowRecord>;
  }

  // Spec 187 rules 2 and 13: the rows of every group are locked (in id order), then the headers and the rows are written
  // in ONE transaction. A group that is linked to another routine moves (no conflict). Nothing here deletes a row.
  async linkGroups(
    routineId: string,
    taskId: null | string,
    refs: RoutineLinkRefs[],
  ): Promise<{ linked: number; moved: number }> {
    const plans = idsOf(refs, 'INSTALLMENT_PLAN');
    const series = idsOf(refs, 'RECURRENCE');
    const splits = idsOf(refs, 'SPLIT');
    const singles = idsOf(refs, 'SINGLE');
    const data = { routine_id: routineId, routine_task_id: taskId };
    const grouped: Prisma.FinancialTransactionWhereInput[] = [
      ...(singles.length ? [{ id: { in: singles } }] : []),
      ...(plans.length ? [{ installment_plan_id: { in: plans } }] : []),
      ...(series.length
        ? [{ recurrence_id: { in: series } }, { split: { recurrence_id: { in: series } } }]
        : []),
      ...(splits.length ? [{ split_id: { in: splits } }] : []),
    ];

    return this.db.client.$transaction(async (tx) => {
      const conditions = [
        ...(singles.length ? [inList('id', singles)] : []),
        ...(plans.length ? [inList('installment_plan_id', plans)] : []),
        ...(series.length
          ? [
              inList('recurrence_id', series),
              Prisma.sql`"split_id" IN (SELECT "id" FROM "financial_splits" WHERE ${inList('recurrence_id', series)})`,
            ]
          : []),
        ...(splits.length ? [inList('split_id', splits)] : []),
      ];

      if (conditions.length === 0) {
        return { linked: 0, moved: 0 };
      }

      await tx.$queryRaw(
        Prisma.sql`SELECT "id" FROM "financial_transactions" WHERE ${Prisma.join(conditions, ' OR ')} ORDER BY "id" FOR UPDATE`,
      );

      const before = await Promise.all([
        singles.length
          ? tx.financialTransaction.findMany({
              select: { routine_id: true },
              where: { id: { in: singles } },
            })
          : [],
        plans.length
          ? tx.financialInstallmentPlan.findMany({
              select: { routine_id: true },
              where: { id: { in: plans } },
            })
          : [],
        series.length
          ? tx.financialRecurrence.findMany({
              select: { routine_id: true },
              where: { id: { in: series } },
            })
          : [],
        splits.length
          ? tx.financialSplit.findMany({
              select: { routine_id: true },
              where: { id: { in: splits } },
            })
          : [],
      ]);
      const moved = before
        .flat()
        .filter((row) => row.routine_id !== null && row.routine_id !== routineId).length;

      if (plans.length) {
        await tx.financialInstallmentPlan.updateMany({ data, where: { id: { in: plans } } });
      }
      if (series.length) {
        await tx.financialRecurrence.updateMany({ data, where: { id: { in: series } } });
        await tx.financialSplit.updateMany({ data, where: { recurrence_id: { in: series } } });
      }
      if (splits.length) {
        await tx.financialSplit.updateMany({ data, where: { id: { in: splits } } });
      }

      const rows = await tx.financialTransaction.updateMany({ data, where: { OR: grouped } });

      return { linked: rows.count, moved };
    });
  }

  // Rule 12: the row leaves the routine (task included: a task never outlives its routine), never Finances.
  async unlinkRow(routineId: string, rowId: string, scope: string): Promise<void> {
    await this.apply(routineId, rowId, scope, { routine_id: null, routine_task_id: null });
  }

  // Decision 5: a series THIS_AND_NEXT changes the header too, so the occurrences born later follow the new task; the
  // routine stays on the rows and on the header.
  async updateRowTask(
    routineId: string,
    rowId: string,
    taskId: null | string,
    scope: string,
  ): Promise<number> {
    return this.apply(routineId, rowId, scope, { routine_task_id: taskId });
  }

  // The group's header follows the scope as 144 does for trips: ONLY_THIS changes the row; THIS_AND_NEXT the row and
  // the later ones (a series header too; a plan header stays); ALL the group and every row. A split acts whole.
  private async apply(
    routineId: string,
    rowId: string,
    scope: string,
    data: LinkPatch,
  ): Promise<number> {
    const row = await this.findRowById(routineId, rowId);

    if (!row) {
      return 0;
    }

    const own = { routine_id: routineId };

    return this.db.client.$transaction(async (tx) => {
      async function rows(where: Prisma.FinancialTransactionWhereInput): Promise<number> {
        return (await tx.financialTransaction.updateMany({ data, where: { ...where, ...own } }))
          .count;
      }

      if (row.split_id) {
        await tx.financialSplit.updateMany({ data, where: { id: row.split_id, ...own } });

        return rows({ split_id: row.split_id });
      }
      if (row.installment_plan_id && row.installment_number !== null) {
        const planId = row.installment_plan_id;

        if (scope === 'ALL') {
          await tx.financialInstallmentPlan.updateMany({ data, where: { id: planId, ...own } });

          return rows({ installment_plan_id: planId });
        }
        if (scope === 'THIS_AND_NEXT') {
          return rows({
            installment_number: { gte: row.installment_number },
            installment_plan_id: planId,
          });
        }

        return rows({ id: row.id });
      }
      if (row.recurrence_id && row.occurrence_number !== null) {
        const seriesId = row.recurrence_id;
        const managed = await tx.financialRecurrence.findFirst({
          select: { id: true },
          where: { id: seriesId, routine_managed: true },
        });

        if (managed) {
          throw new UnprocessableEntityException({
            code: 'ROUTINE_LINK_NOT_ALLOWED',
            items: [{ groupId: seriesId, reason: 'MANAGED_BY_ROUTINE' }],
            message: 'A series a routine task drives cannot be changed here',
            statusCode: 422,
          });
        }

        if (scope === 'ALL') {
          await tx.financialRecurrence.updateMany({ data, where: { id: seriesId, ...own } });

          return rows({ recurrence_id: seriesId });
        }
        if (scope === 'THIS_AND_NEXT') {
          await tx.financialRecurrence.updateMany({ data, where: { id: seriesId, ...own } });

          return rows({
            occurrence_number: { gte: row.occurrence_number },
            recurrence_id: seriesId,
          });
        }

        return rows({ id: row.id });
      }

      return rows({ id: row.id });
    });
  }

  // One grouped statement: how many rows each task (and the routine alone) has.
  async countRows(routineId: string): Promise<{ count: number; task_id: null | string }[]> {
    const groups = await this.db.client.financialTransaction.groupBy({
      _count: { _all: true },
      by: ['routine_task_id'],
      where: { routine_id: routineId },
    });

    return groups.map((group) => ({ count: group._count._all, task_id: group.routine_task_id }));
  }

  // Section 4: the user's own rows, plans, series and splits in the family's routines lose the link.
  async unlinkUserFromFamilyRoutines(userId: string, familyId: string): Promise<number> {
    const routines = await this.db.client.routine.findMany({
      select: { id: true },
      where: { owner: OwnerType.FAMILY, owner_id: familyId },
    });
    const routineIds = routines.map((routine) => routine.id);

    if (routineIds.length === 0) {
      return 0;
    }

    const mine = { owner: OwnerType.USER, owner_id: userId, routine_id: { in: routineIds } };
    const data = { routine_id: null, routine_task_id: null };

    return this.db.client.$transaction(async (tx) => {
      await tx.financialInstallmentPlan.updateMany({ data, where: mine });
      await tx.financialRecurrence.updateMany({ data, where: { ...mine, routine_managed: false } });
      await tx.financialSplit.updateMany({ data, where: mine });

      return (await tx.financialTransaction.updateMany({ data, where: mine })).count;
    });
  }
}
