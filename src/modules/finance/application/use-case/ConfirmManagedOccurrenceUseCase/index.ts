import { BadRequestException, Inject } from '@nestjs/common';

import {
  ConfirmManagedOccurrenceInput,
  ConfirmManagedOccurrenceSchema,
} from '@finance/application/dto/ManagedRecurrence';
import { MaterializationGate } from '@finance/application/service/MaterializationGate';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { EnsureTransactionConsistencyUseCase } from '@finance/application/use-case/EnsureTransactionConsistencyUseCase';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  IFinanceInvoicePaymentRepository,
  IFinanceRecurrenceRepository,
} from '@finance/domain/repository';
import { firstUnpaidInvoiceMonth, invoiceMonthOf } from '@finance/domain/service/InvoiceCalculator';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// What a DONE mark made of the open occurrence. `reused` = the occurrence already was a real row (edited "Only this one"
// before the mark): nothing was created and the mark must not record it.
export type ConfirmedOccurrence =
  | { currency: string; date: string; reused: false; rowId: string; value: number }
  | { reused: true };

// Spec 188 FR 8: the open occurrence of the task's ACTIVE series becomes a real, UNPAID row dated on `doneOn` (spec 034 FR 21
// path: `createOccurrence`), with the plan's template. A card row lands on the first invoice of its date that has no payment
// record (034 FR 11), so the mark never fails because of a paid invoice, and it is effective (not projected). Runs inside the
// caller's ambient transaction. Returns null when the task has no active plan.
export class ConfirmManagedOccurrenceUseCase implements UseCaseWithParams<
  ConfirmManagedOccurrenceInput,
  ConfirmedOccurrence | null
> {
  constructor(
    @Inject(MaterializationGate)
    private readonly materializationGate: MaterializationGate,
    @Inject(EnsureTransactionConsistencyUseCase)
    private readonly ensureTransactionConsistencyUseCase: EnsureTransactionConsistencyUseCase,
    @Inject('IFinanceInvoicePaymentRepository')
    private readonly invoicePaymentRepository: IFinanceInvoicePaymentRepository,
    @Inject('IFinanceRecurrenceRepository')
    private readonly recurrenceRepository: IFinanceRecurrenceRepository,
  ) {}

  async execute(params: ConfirmManagedOccurrenceInput): Promise<ConfirmedOccurrence | null> {
    const input = validate(ConfirmManagedOccurrenceSchema, params);
    const series = await this.recurrenceRepository.findActiveManagedByTaskId(input.taskId);

    if (!series || !hasOwnerAccess(input.accessibleOwners, series)) {
      return null;
    }

    ensureOwnerWritable(input.accessibleOwners, series);

    // The day it was done: never in the future.
    if (input.doneOn > input.today) {
      throw new BadRequestException('The done day cannot be in the future');
    }

    const number = series.firstNumber + series.lastGeneratedNumber;
    const made = await this.recurrenceRepository.findFutureNumbers([
      { afterNumber: number - 1, recurrenceId: series.id },
    ]);

    if (made.some((item) => item.occurrenceNumber === number)) {
      return { reused: true };
    }

    const { card } = await this.ensureTransactionConsistencyUseCase.execute({
      accessibleOwners: input.accessibleOwners,
      accountId: series.accountId ?? undefined,
      blockArchivedAccount: false,
      categoryId: series.categoryId,
      creditCardId: series.creditCardId ?? undefined,
      owner: series.owner,
      ownerId: series.ownerId,
      type: series.type,
    });
    let invoiceMonth: string | undefined;

    if (card) {
      const payments = await this.invoicePaymentRepository.findByCardIds([card.id]);

      invoiceMonth = firstUnpaidInvoiceMonth(
        invoiceMonthOf(input.doneOn, card.closingDay),
        new Set(payments.map((payment) => payment.invoiceMonth)),
      );
    }

    const row = await this.recurrenceRepository.createOccurrence({
      date: input.doneOn,
      invoiceMonth,
      number,
      // Unpaid: the payment is confirmed in Finances (033/097).
      paid: card ? undefined : false,
      projected: false,
      recurrenceId: series.id,
    });

    this.materializationGate.invalidate([series.ownerId]);

    return {
      currency: row.currency,
      date: row.date,
      reused: false,
      rowId: row.id,
      value: row.value,
    };
  }
}
