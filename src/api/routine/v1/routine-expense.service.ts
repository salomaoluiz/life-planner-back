import { BadRequestException, Injectable } from '@nestjs/common';

import {
  CandidatesApiType,
  ExpensesApiType,
  LinkedApiType,
  UpdatedApiType,
} from '@api/routine/v1/dto/routine-expense.dto';
import { RoutineContextService } from '@api/routine/v1/routine-context.service';
import {
  BRL,
  PayerNames,
  rateKey,
  RateTable,
  stockRateDate,
  toCandidate,
  toCategoryLookups,
  toExpenseItem,
  toSummary,
  windowStart,
} from '@api/routine/v1/routine-expense-output';
import { FindRoutineLinkCandidatesUseCase } from '@finance/application/use-case/FindRoutineLinkCandidatesUseCase';
import { FindRoutineRowsUseCase } from '@finance/application/use-case/FindRoutineRowsUseCase';
import { GetCategoriesUseCase } from '@finance/application/use-case/GetCategoriesUseCase';
import { GetRoutineExpenseTotalsUseCase } from '@finance/application/use-case/GetRoutineExpenseTotalsUseCase';
import { LinkRowsToRoutineUseCase } from '@finance/application/use-case/LinkRowsToRoutineUseCase';
import { UnlinkRowsFromRoutineUseCase } from '@finance/application/use-case/UnlinkRowsFromRoutineUseCase';
import { UpdateRoutineRowsTaskUseCase } from '@finance/application/use-case/UpdateRoutineRowsTaskUseCase';
import { RoutineGroupRef, RoutineUnlinkScope } from '@finance/domain/entity/RoutineLink';
import { compose, composeStock, shiftMonth } from '@finance/domain/service/RoutineExpenseTotals';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { LinkableRoutine } from '@routine/application/dto/RoutineLink';
import { AssertRoutineLinkableUseCase } from '@routine/application/use-case/AssertRoutineLinkableUseCase';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';
import { GetRoutineConsumptionValuesUseCase } from '@stock/application/use-case/GetRoutineConsumptionValuesUseCase';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

const MONTHS_BACK = 24;

interface FxNeed {
  currency: string;
  date: string;
}

function routineRef(linkable: LinkableRoutine) {
  const { archived, id, ownerId, ownerType } = linkable.routine;

  return { archived, id, ownerId, ownerType };
}
function uniqueNeeds(needs: FxNeed[]): FxNeed[] {
  return [...new Map(needs.map((need) => [rateKey(need.currency, need.date), need])).values()];
}

// Spec 187: the only place that touches routine, finance, stock, investment and user together (modules never import each
// other). Every rule lives in the use cases; this service resolves the caller, the owners, the clock, the rates and the names.
@Injectable()
export class RoutineExpenseService {
  constructor(
    private readonly context: RoutineContextService,
    private readonly db: Database,
    private readonly assertRoutineLinkableUseCase: AssertRoutineLinkableUseCase,
    private readonly findRoutineRowsUseCase: FindRoutineRowsUseCase,
    private readonly getRoutineExpenseTotalsUseCase: GetRoutineExpenseTotalsUseCase,
    private readonly findRoutineLinkCandidatesUseCase: FindRoutineLinkCandidatesUseCase,
    private readonly linkRowsToRoutineUseCase: LinkRowsToRoutineUseCase,
    private readonly unlinkRowsFromRoutineUseCase: UnlinkRowsFromRoutineUseCase,
    private readonly updateRoutineRowsTaskUseCase: UpdateRoutineRowsTaskUseCase,
    private readonly getRoutineConsumptionValuesUseCase: GetRoutineConsumptionValuesUseCase,
    private readonly getFxRatesOnOrBeforeUseCase: GetFxRatesOnOrBeforeUseCase,
    private readonly findUsersByIdsUseCase: FindUsersByIdsUseCase,
    private readonly getCategoriesUseCase: GetCategoriesUseCase,
  ) {}

  async candidates(
    userId: string,
    id: string,
    query: { cursor?: string; from?: string; q?: string; to?: string },
  ): Promise<CandidatesApiType> {
    const { accessibleOwners } = await this.context.access(userId);
    const { today } = await this.context.clock(userId);
    const linkable = await this.assertRoutineLinkableUseCase.execute({
      accessibleOwners,
      id,
      write: false,
    });
    const result = await this.findRoutineLinkCandidatesUseCase.execute({
      ...query,
      accessibleOwners,
      actorUserId: userId,
      routine: routineRef(linkable),
      today,
    });
    const family = linkable.routine.ownerType === OwnerType.FAMILY;
    const all = [...(result.suggestions ?? []), ...result.items];
    const names = family
      ? await this.payerNames(
          all.flatMap((candidate) =>
            candidate.owner === OwnerType.USER ? [candidate.ownerId] : [],
          ),
        )
      : new Map<string, string>();
    const categories = await this.categories(
      accessibleOwners,
      all.map((candidate) => candidate.categoryId),
    );

    return {
      items: result.items.map((candidate) => toCandidate(candidate, names, family)),
      lookups: { categories },
      nextCursor: result.nextCursor,
      ...(result.suggestions
        ? {
            suggestions: result.suggestions.map((candidate) =>
              toCandidate(candidate, names, family),
            ),
          }
        : {}),
    };
  }

  async changeTask(
    userId: string,
    id: string,
    rowId: string,
    taskId: null | string,
    scope?: RoutineUnlinkScope,
  ): Promise<UpdatedApiType> {
    const { accessibleOwners } = await this.context.access(userId);

    return this.db.runInTransaction(async () => {
      const linkable = await this.assertRoutineLinkableUseCase.execute({
        accessibleOwners,
        id,
        taskId: taskId ?? undefined,
        write: true,
      });

      return this.updateRoutineRowsTaskUseCase.execute({
        accessibleOwners,
        actorUserId: userId,
        routine: routineRef(linkable),
        rowId,
        scope,
        taskId,
      });
    });
  }

  async expenses(
    userId: string,
    id: string,
    query: { cursor?: string; month?: string },
  ): Promise<ExpensesApiType> {
    const { accessibleOwners } = await this.context.access(userId);
    const { timeZone, today } = await this.context.clock(userId);
    const currentMonth = today.slice(0, 7);
    const month = query.month ?? currentMonth;

    if (month > currentMonth || month < shiftMonth(currentMonth, -MONTHS_BACK)) {
      throw new BadRequestException(
        `The month must be the current one or at most ${MONTHS_BACK} months back`,
      );
    }

    const linkable = await this.assertRoutineLinkableUseCase.execute({
      accessibleOwners,
      id,
      write: false,
    });
    const routine = routineRef(linkable);
    const page = await this.findRoutineRowsUseCase.execute({
      accessibleOwners,
      actorUserId: userId,
      cursor: query.cursor,
      month,
      routine,
      today,
    });
    const first = query.cursor === undefined;
    const [totals, stockValues] = first
      ? await Promise.all([
          this.getRoutineExpenseTotalsUseCase.execute({
            currentMonth,
            month,
            routineId: id,
            today,
          }),
          this.getRoutineConsumptionValuesUseCase.execute({
            from: `${windowStart(month, currentMonth)}-01`,
            taskIds: linkable.tasks.map((task) => task.id),
            timeZone,
            to: today,
          }),
        ])
      : [undefined, undefined];
    // ONE rates read serves the foreign rows of the page, the totals and the stock groups.
    const rates = await this.rates([
      ...page.items.flatMap((item) =>
        item.currency === BRL ? [] : [{ currency: item.currency, date: item.date }],
      ),
      ...(totals?.foreign ?? []).map((row) => ({ currency: row.currency, date: row.date })),
      ...(stockValues?.groups ?? []).flatMap((group) =>
        group.currency === BRL
          ? []
          : [{ currency: group.currency, date: stockRateDate(group.month, today) }],
      ),
    ]);
    const family = linkable.routine.ownerType === OwnerType.FAMILY;
    const names = family
      ? await this.payerNames(page.items.flatMap((item) => (item.payerId ? [item.payerId] : [])))
      : new Map<string, string>();
    const categories = await this.categories(
      accessibleOwners,
      page.items.map((item) => item.categoryId),
    );

    return {
      items: page.items.map((item) => toExpenseItem(item, names, rates, family)),
      lookups: {
        categories,
        tasks: linkable.tasks.map(({ id: taskId, name }) => ({ id: taskId, name })),
      },
      nextCursor: page.nextCursor,
      ...(totals && stockValues
        ? {
            summary: toSummary(
              compose({
                buckets: totals.buckets,
                currentMonth,
                foreign: totals.foreign,
                month,
                rateOf: (currency, date) => rates.get(rateKey(currency, date)) ?? null,
              }),
              composeStock({
                currentMonth,
                groups: stockValues.groups,
                month,
                rateOf: (currency, groupMonth) =>
                  rates.get(rateKey(currency, stockRateDate(groupMonth, today))) ?? null,
              }),
            ),
          }
        : {}),
    };
  }

  async link(
    userId: string,
    id: string,
    body: { items: RoutineGroupRef[]; taskId?: string },
  ): Promise<LinkedApiType> {
    const { accessibleOwners } = await this.context.access(userId);

    return this.db.runInTransaction(async () => {
      const linkable = await this.assertRoutineLinkableUseCase.execute({
        accessibleOwners,
        id,
        taskId: body.taskId,
        write: true,
      });

      return this.linkRowsToRoutineUseCase.execute({
        accessibleOwners,
        actorUserId: userId,
        items: body.items,
        routine: routineRef(linkable),
        taskId: linkable.taskId,
      });
    });
  }

  async unlink(
    userId: string,
    id: string,
    rowId: string,
    scope?: RoutineUnlinkScope,
  ): Promise<void> {
    const { accessibleOwners } = await this.context.access(userId);

    await this.db.runInTransaction(async () => {
      const linkable = await this.assertRoutineLinkableUseCase.execute({
        accessibleOwners,
        id,
        write: true,
      });

      await this.unlinkRowsFromRoutineUseCase.execute({
        accessibleOwners,
        actorUserId: userId,
        routine: routineRef(linkable),
        rowId,
        scope,
      });
    });
  }

  // The categories the requester can read (family and personal), as a tree path; ONE read, only when a row has a category.
  // `archived` is dropped so the categories of an archived family still name their rows.
  private async categories(accessibleOwners: OwnerAccess[], ids: (null | string | undefined)[]) {
    if (!ids.some(Boolean)) {
      return [];
    }

    const categories = await this.getCategoriesUseCase.execute({
      accessibleOwners: accessibleOwners.map(({ owner, ownerId }) => ({ owner, ownerId })),
    });

    return toCategoryLookups(ids, categories);
  }

  // Names only (never the e-mail); ONE call for every payer, none when nobody paid personally.
  private async payerNames(ids: string[]): Promise<PayerNames> {
    if (ids.length === 0) {
      return new Map();
    }

    const users = await this.findUsersByIdsUseCase.execute({ ids });

    return new Map(users.map((user) => [user.id, user.name]));
  }

  // Spec 145 rule 21: the stored rate on or before each (currency, date); ONE batched read, only when something is foreign.
  private async rates(needs: FxNeed[]): Promise<RateTable> {
    const unique = uniqueNeeds(needs);

    if (unique.length === 0) {
      return new Map();
    }

    const found = await this.getFxRatesOnOrBeforeUseCase.execute({ needs: unique });

    return new Map(found.map((entry) => [rateKey(entry.currency, entry.date), Number(entry.rate)]));
  }
}
