import { ForbiddenException, Inject, UnprocessableEntityException } from '@nestjs/common';

import {
  CreateRecurrenceInput,
  CreateRecurrenceSchema,
} from '@finance/application/dto/CreateRecurrence';
import { assertFrequencyAllowed } from '@finance/application/service/FrequencyGuard';
import { MaterializationGate } from '@finance/application/service/MaterializationGate';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { resolveTripLink } from '@finance/application/service/TripLinkGuard';
import {
  CardInvoiceData,
  ComputeCardInvoicesUseCase,
} from '@finance/application/use-case/ComputeCardInvoicesUseCase';
import { PROJECTED_ONLY_CARD_EXPENSES } from '@finance/application/use-case/CreateTransactionUseCase';
import { EnsureTransactionConsistencyUseCase } from '@finance/application/use-case/EnsureTransactionConsistencyUseCase';
import AccountEntity from '@finance/domain/entity/AccountEntity';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import RecurrenceEntity from '@finance/domain/entity/RecurrenceEntity';
import TransactionEntity from '@finance/domain/entity/TransactionEntity';
import { TransactionType } from '@finance/domain/enum';
import { IFinanceRecurrenceRepository } from '@finance/domain/repository';
import { isOverLimit } from '@finance/domain/service/InvoiceCalculator';
import {
  lastDayOfMonth,
  planMaterialization,
  toOccurrenceRows,
} from '@finance/domain/service/RecurrenceSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface RecurrenceWithOccurrences {
  invoiceData?: CardInvoiceData[];
  occurrences: TransactionEntity[];
  overLimit: boolean;
  recurrence: RecurrenceEntity;
}

export class CreateRecurrenceUseCase implements UseCaseWithParams<
  CreateRecurrenceInput,
  RecurrenceWithOccurrences
> {
  constructor(
    @Inject(MaterializationGate)
    private readonly materializationGate: MaterializationGate,
    @Inject(ComputeCardInvoicesUseCase)
    private readonly computeCardInvoicesUseCase: ComputeCardInvoicesUseCase,
    @Inject(EnsureTransactionConsistencyUseCase)
    private readonly ensureTransactionConsistencyUseCase: EnsureTransactionConsistencyUseCase,
    @Inject('IFinanceRecurrenceRepository')
    private readonly recurrenceRepository: IFinanceRecurrenceRepository,
  ) {}

  async execute(params: CreateRecurrenceInput): Promise<RecurrenceWithOccurrences> {
    const input = validate(CreateRecurrenceSchema, params);

    if (!hasOwnerAccess(input.accessibleOwners, { owner: input.owner, ownerId: input.ownerId })) {
      throw new ForbiddenException('Owner not accessible');
    }

    ensureOwnerWritable(input.accessibleOwners, { owner: input.owner, ownerId: input.ownerId });

    if (input.creditCardId !== undefined && input.paid !== undefined) {
      throw new UnprocessableEntityException('Card purchases follow their invoice');
    }

    const { account, card } = await this.ensureTransactionConsistencyUseCase.execute({
      accessibleOwners: input.accessibleOwners,
      accountId: input.accountId,
      blockArchivedAccount: true,
      blockArchivedCategory: true,
      categoryId: input.categoryId,
      creditCardId: input.creditCardId,
      currency: input.currency,
      owner: input.owner,
      ownerId: input.ownerId,
      type: input.type,
    });

    if (input.projected === true && (!card || input.type !== TransactionType.EXPENSE)) {
      throw new UnprocessableEntityException(PROJECTED_ONLY_CARD_EXPENSES);
    }

    assertFrequencyAllowed(input.frequency);

    const rule = { endDate: input.endDate, frequency: input.frequency, startDate: input.date };
    const plan = planMaterialization({
      firstNumber: 1,
      horizon: lastDayOfMonth(input.today),
      lastGeneratedNumber: 0,
      rule,
      skippedNumbers: [],
    });

    // A new series on an invoice that is already paid is refused by the write (like any purchase).
    const rows = toOccurrenceRows(
      plan.occurrences,
      card ? { closingDay: card.closingDay, paidMonths: new Set() } : undefined,
      input.paid ?? input.date <= input.today,
    );

    const id = await this.recurrenceRepository.create({
      accountId: input.accountId,
      categoryId: input.categoryId,
      creditCardId: input.creditCardId,
      currency: (card ?? (account as AccountEntity)).currency,
      description: input.description,
      endDate: input.endDate,
      frequency: input.frequency,
      lastGeneratedNumber: plan.lastGeneratedNumber,
      nextOccurrenceDate: plan.nextOccurrenceDate,
      notes: input.notes,
      owner: input.owner,
      ownerId: input.ownerId,
      projected: input.projected,
      rows,
      startDate: input.date,
      status: plan.status,
      tags: input.tags,
      tripBookingId: input.trip?.bookingId,
      tripId: resolveTripLink(input.trip, input.accessibleOwners, [
        { owner: input.owner, ownerId: input.ownerId },
      ]),
      type: input.type,
      value: input.value,
    });

    this.materializationGate.invalidate([input.ownerId]);

    const [recurrence, occurrences] = await Promise.all([
      this.recurrenceRepository.findById(id) as Promise<RecurrenceEntity>,
      this.recurrenceRepository.findOccurrences(id),
    ]);

    if (!card) {
      return { occurrences, overLimit: false, recurrence };
    }

    const invoiceData = await this.computeCardInvoicesUseCase.execute({
      cards: [card],
      today: input.today,
    });

    return {
      invoiceData,
      occurrences,
      overLimit: isOverLimit(invoiceData[0].invoices, card.limit),
      recurrence,
    };
  }
}
