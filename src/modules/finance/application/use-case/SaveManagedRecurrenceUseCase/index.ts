import { Inject, NotFoundException } from '@nestjs/common';

import {
  SaveManagedRecurrenceInput,
  SaveManagedRecurrenceSchema,
} from '@finance/application/dto/ManagedRecurrence';
import { assertFrequencyAllowed } from '@finance/application/service/FrequencyGuard';
import { expenseConsistencyRefusal } from '@finance/application/service/ManagedSeries';
import { MaterializationGate } from '@finance/application/service/MaterializationGate';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { EnsureTransactionConsistencyUseCase } from '@finance/application/use-case/EnsureTransactionConsistencyUseCase';
import RecurrenceEntity from '@finance/domain/entity/RecurrenceEntity';
import { RecurrenceStatus, TransactionType } from '@finance/domain/enum';
import { IFinanceRecurrenceRepository, IFinanceTagRepository } from '@finance/domain/repository';
import { positionFor } from '@finance/domain/service/ManagedSeriesPosition';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 188 FR 1-4: the series a routine task drives. Creates it (unique ACTIVE one per task) or, when the task already has an
// ACTIVE plan, rewrites its template and position IN PLACE (the id is stable for the life of the plan). Never creates a real row.
export class SaveManagedRecurrenceUseCase implements UseCaseWithParams<
  SaveManagedRecurrenceInput,
  { recurrence: RecurrenceEntity }
> {
  constructor(
    @Inject(MaterializationGate)
    private readonly materializationGate: MaterializationGate,
    @Inject(EnsureTransactionConsistencyUseCase)
    private readonly ensureTransactionConsistencyUseCase: EnsureTransactionConsistencyUseCase,
    @Inject('IFinanceRecurrenceRepository')
    private readonly recurrenceRepository: IFinanceRecurrenceRepository,
    @Inject('IFinanceTagRepository')
    private readonly tagRepository: IFinanceTagRepository,
  ) {}

  async execute(params: SaveManagedRecurrenceInput): Promise<{ recurrence: RecurrenceEntity }> {
    const input = validate(SaveManagedRecurrenceSchema, params);
    const { owner, ownerId, rule, schedule, template } = input;

    ensureOwnerWritable(input.accessibleOwners, { owner, ownerId });
    assertFrequencyAllowed(rule);

    // The source and the category follow the 034 rules (same owner, not archived, not a system category).
    const { account, card } = await this.ensureTransactionConsistencyUseCase
      .execute({
        accessibleOwners: input.accessibleOwners,
        accountId: template.accountId,
        blockArchivedAccount: true,
        blockArchivedCategory: true,
        categoryId: template.categoryId,
        creditCardId: template.creditCardId,
        owner,
        ownerId,
        type: TransactionType.EXPENSE,
      })
      .catch((error: unknown) => {
        throw expenseConsistencyRefusal(error);
      });
    const currency = (card ?? (account as NonNullable<typeof account>)).currency;
    const tags = await this.tagNames(template.tagIds ?? [], { owner, ownerId });
    const existing = await this.recurrenceRepository.findActiveManagedByTaskId(input.taskId);
    const projected = template.creditCardId !== undefined;
    // The open position is a pure function of the task (and the real rows of the series), spec 188 FR 11.
    const position = positionFor({
      highestRealNumber: existing
        ? (await this.recurrenceRepository.findRealStats(existing.id)).highestNumber
        : 0,
      mode: schedule.mode,
      openDate: schedule.openDate,
      rule,
      skippedNumbers: existing?.skippedNumbers ?? [],
      taskEndDate: schedule.taskEndDate,
      taskStartDate: schedule.taskStartDate,
    });
    let id: string;

    if (existing) {
      id = existing.id;
      await this.recurrenceRepository.updateManaged({
        id,
        patch: {
          accountId: template.accountId ?? null,
          categoryId: template.categoryId,
          creditCardId: template.creditCardId ?? null,
          currency,
          description: template.description,
          endDate: schedule.taskEndDate,
          firstNumber: position.firstNumber,
          frequency: rule,
          lastGeneratedNumber: position.lastGeneratedNumber,
          nextOccurrenceDate: position.nextOccurrenceDate,
          notes: template.notes,
          projected,
          skippedNumbers: position.skippedNumbers,
          startDate: position.startDate,
          value: template.value,
        },
        tags,
      });
    } else {
      id = await this.recurrenceRepository.create({
        accountId: template.accountId,
        categoryId: template.categoryId,
        creditCardId: template.creditCardId,
        currency,
        description: template.description,
        endDate: schedule.taskEndDate,
        firstNumber: position.firstNumber,
        frequency: rule,
        lastGeneratedNumber: position.lastGeneratedNumber,
        nextOccurrenceDate: position.nextOccurrenceDate,
        notes: template.notes,
        owner,
        ownerId,
        // Spec 096: a card series' occurrences stay projected until a DONE mark confirms them.
        projected,
        routineId: input.routineId,
        routineManaged: true,
        routineTaskId: input.taskId,
        rows: [],
        skippedNumbers: position.skippedNumbers,
        startDate: position.startDate,
        status: RecurrenceStatus.ACTIVE,
        tags,
        type: TransactionType.EXPENSE,
        value: template.value,
      });
    }

    this.materializationGate.invalidate([ownerId]);

    return { recurrence: (await this.recurrenceRepository.findById(id)) as RecurrenceEntity };
  }

  // The plan names tags by id (the API contract); 034 stores them by name.
  private async tagNames(
    ids: string[],
    owner: { owner: string; ownerId: string },
  ): Promise<string[] | undefined> {
    if (ids.length === 0) {
      return [];
    }

    const tags = await this.tagRepository.findTagsByIds(ids);
    const usable = tags.filter((tag) =>
      tag.scopes.some((scope) => scope.owner === owner.owner && scope.ownerId === owner.ownerId),
    );

    if (usable.length !== new Set(ids).size) {
      throw new NotFoundException('Tag not found');
    }

    const byId = new Map(usable.map((tag) => [tag.id, tag.name]));

    return ids.flatMap((id) => byId.get(id) ?? []);
  }
}
