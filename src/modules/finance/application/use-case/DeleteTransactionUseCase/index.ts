import { Inject, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import {
  DeleteTransactionInput,
  DeleteTransactionSchema,
} from '@finance/application/dto/DeleteTransaction';
import { assertNotManaged } from '@finance/application/service/ManagedSeries';
import { MaterializationGate } from '@finance/application/service/MaterializationGate';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  CARD_CREDIT_KEYS,
  EXTERNALLY_LOCKED_CODE,
  EXTERNALLY_LOCKED_MESSAGE,
  INVESTMENT_KEYS,
  INVESTMENT_ROW_USE_OPERATION,
  SPLIT_ROW_USE_SPLIT,
  TRANSACTION_FROM_STOCK_PURCHASE,
  TRANSFER_KEYS,
  TRANSFER_ROW_USE_TRANSFER,
} from '@finance/domain/entity/SystemCategory';
import { InstallmentEditScope, SystemCategoryKey } from '@finance/domain/enum';
import {
  IFinanceCardCreditRepository,
  IFinanceRecurrenceRepository,
  IFinanceTransactionRepository,
} from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export class DeleteTransactionUseCase implements UseCaseWithParams<DeleteTransactionInput, void> {
  constructor(
    @Inject(MaterializationGate)
    private readonly materializationGate: MaterializationGate,
    @Inject('IFinanceCardCreditRepository')
    private readonly cardCreditRepository: IFinanceCardCreditRepository,
    @Inject('IFinanceRecurrenceRepository')
    private readonly recurrenceRepository: IFinanceRecurrenceRepository,
    @Inject('IFinanceTransactionRepository')
    private readonly transactionRepository: IFinanceTransactionRepository,
  ) {}

  async execute(params: DeleteTransactionInput): Promise<void> {
    const input = validate(DeleteTransactionSchema, params);

    const transaction = await this.transactionRepository.findTransactionScalarsById(input.id);

    if (!transaction || !hasOwnerAccess(input.accessibleOwners, transaction)) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, transaction);

    // An installment only goes away with its whole plan (spec 030 FR 19).
    if (transaction.installmentPlanId) {
      throw new UnprocessableEntityException('Delete the installment plan');
    }

    if (transaction.recurrenceId && input.scope === undefined) {
      throw new UnprocessableEntityException('Choose the delete scope');
    }
    if (transaction.recurrenceId && input.scope !== InstallmentEditScope.ONLY_THIS) {
      // Spec 188 FR 14: a managed series answers with its own code.
      const series = await this.recurrenceRepository.findById(transaction.recurrenceId);

      if (series) {
        assertNotManaged(series);
      }

      throw new UnprocessableEntityException('Use the recurrence to delete more occurrences');
    }

    // Spec 107 FR 16: a row managed by another module changes only through it.
    if (transaction.externalLock !== null) {
      throw new UnprocessableEntityException({
        code: EXTERNALLY_LOCKED_CODE,
        message: EXTERNALLY_LOCKED_MESSAGE,
      });
    }

    // Spec 120 FR 40: the posting of a stock purchase is deleted through the purchase.
    if (transaction.stockPurchaseId !== null && !input.fromStockPurchase) {
      throw new UnprocessableEntityException(TRANSACTION_FROM_STOCK_PURCHASE);
    }

    // Spec 119 FR 21: the parts of a split change only through the split.
    if (transaction.splitId !== null) {
      throw new UnprocessableEntityException(SPLIT_ROW_USE_SPLIT);
    }

    // Spec 098 FR 6: a transfer row goes away only with its transfer.
    if (
      transaction.category.systemKey !== null &&
      TRANSFER_KEYS.includes(transaction.category.systemKey)
    ) {
      throw new UnprocessableEntityException(TRANSFER_ROW_USE_TRANSFER);
    }

    // Spec 102 FR 22: the rows of an investment operation change through the operation.
    if (
      transaction.category.systemKey !== null &&
      INVESTMENT_KEYS.includes(transaction.category.systemKey)
    ) {
      throw new UnprocessableEntityException(INVESTMENT_ROW_USE_OPERATION);
    }

    // The payment transaction goes away only with the payment itself.
    if (transaction.category.systemKey === SystemCategoryKey.INVOICE_PAYMENT) {
      throw new UnprocessableEntityException('Use the invoice to change this payment');
    }

    // Refunds, discounts and early payments are removed through the card endpoints (spec 032).
    if (
      transaction.category.systemKey !== null &&
      CARD_CREDIT_KEYS.includes(transaction.category.systemKey)
    ) {
      throw new UnprocessableEntityException('Use the card to change this credit');
    }

    // A purchase that was refunded goes away only after its refunds (spec 032 FR 26).
    if ((await this.cardCreditRepository.countRefundsByTransactionId(transaction.id)) > 0) {
      throw new UnprocessableEntityException('Delete its refunds first');
    }

    await this.transactionRepository.deleteTransaction(input.id);

    // A projected occurrence that was made real and is now deleted must not come back at the horizon (FR 29).
    if (transaction.recurrenceId) {
      await this.hideDeletedNumber(
        transaction.recurrenceId,
        transaction.occurrenceNumber as number,
      );
    }
  }

  private async hideDeletedNumber(recurrenceId: string, occurrenceNumber: number): Promise<void> {
    const series = await this.recurrenceRepository.findById(recurrenceId);

    if (series && occurrenceNumber > series.firstNumber - 1 + series.lastGeneratedNumber) {
      await this.recurrenceRepository.skipNumber(series.id, occurrenceNumber);
    }

    if (series) {
      this.materializationGate.invalidate([series.ownerId]);
    }
  }
}
