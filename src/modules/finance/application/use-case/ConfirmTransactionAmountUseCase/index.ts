import { Inject, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import {
  ConfirmTransactionAmountInput,
  ConfirmTransactionAmountSchema,
} from '@finance/application/dto/ConfirmTransactionAmount';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { ComputeCardInvoicesUseCase } from '@finance/application/use-case/ComputeCardInvoicesUseCase';
import { TransactionWithLimit } from '@finance/application/use-case/CreateTransactionUseCase';
import { EnsureTransactionConsistencyUseCase } from '@finance/application/use-case/EnsureTransactionConsistencyUseCase';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { IFinanceTransactionRepository } from '@finance/domain/repository';
import { isOverLimit } from '@finance/domain/service/InvoiceCalculator';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 145 rule 17: the real BRL value replaces the estimate; the original amount and the entry rate stay. The write is a
// value edit, so the ledger and the stored invoice totals follow in the same transaction and a paid invoice month is
// refused by the datasource under the card lock.
export class ConfirmTransactionAmountUseCase implements UseCaseWithParams<
  ConfirmTransactionAmountInput,
  TransactionWithLimit
> {
  constructor(
    @Inject(ComputeCardInvoicesUseCase)
    private readonly computeCardInvoicesUseCase: ComputeCardInvoicesUseCase,
    @Inject(EnsureTransactionConsistencyUseCase)
    private readonly ensureTransactionConsistencyUseCase: EnsureTransactionConsistencyUseCase,
    @Inject('IFinanceTransactionRepository')
    private readonly transactionRepository: IFinanceTransactionRepository,
  ) {}

  async execute(params: ConfirmTransactionAmountInput): Promise<TransactionWithLimit> {
    const input = validate(ConfirmTransactionAmountSchema, params);
    const transaction = await this.transactionRepository.findTransactionScalarsById(input.id);

    if (!transaction || !hasOwnerAccess(input.accessibleOwners, transaction)) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, transaction);

    if (!transaction.amountEstimated) {
      throw new UnprocessableEntityException({
        code: 'NOT_ESTIMATED',
        message: 'The amount of this transaction is not an estimate',
        statusCode: 422,
      });
    }

    if (input.iofAmount !== undefined && input.iofAmount > input.value) {
      throw new UnprocessableEntityException({
        code: 'IOF_TOO_LARGE',
        message: 'The IOF cannot be larger than the amount',
        statusCode: 422,
      });
    }

    const updated = await this.transactionRepository.updateTransaction({
      amountEstimated: false,
      id: input.id,
      iofAmount: input.iofAmount,
      value: input.value,
    });

    if (!transaction.creditCardId) {
      return { overLimit: false, transaction: updated };
    }

    const { card } = await this.ensureTransactionConsistencyUseCase.execute({
      accessibleOwners: input.accessibleOwners,
      blockArchivedAccount: false,
      blockArchivedCategory: false,
      categoryId: transaction.categoryId,
      creditCardId: transaction.creditCardId,
      currency: transaction.currency,
      owner: transaction.owner,
      ownerId: transaction.ownerId,
      type: transaction.type,
    });

    if (!card) {
      return { overLimit: false, transaction: updated };
    }

    const invoiceData = await this.computeCardInvoicesUseCase.execute({
      cards: [card],
      today: input.today,
    });

    return {
      invoiceData,
      overLimit: isOverLimit(invoiceData[0].invoices, card.limit),
      transaction: updated,
    };
  }
}
