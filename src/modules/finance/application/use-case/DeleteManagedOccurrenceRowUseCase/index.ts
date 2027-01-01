import { Inject, NotFoundException } from '@nestjs/common';

import {
  DeleteManagedOccurrenceRowInput,
  DeleteManagedOccurrenceRowSchema,
} from '@finance/application/dto/ManagedRecurrence';
import { expenseRowPaidRefusal } from '@finance/application/service/ManagedSeries';
import { MaterializationGate } from '@finance/application/service/MaterializationGate';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { ResolveCardRowsPaidUseCase } from '@finance/application/use-case/ResolveCardRowsPaidUseCase';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { IFinanceTransactionRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 188 FR 10: undoing a mark deletes the row that mark created (its id is stored on the mark), so its occurrence is
// projected again once the series is re-synced. A paid row (account row `paid`, card row whose invoice is paid) is refused with
// 409 `EXPENSE_ROW_PAID { rowId }` and nothing is deleted. The occurrence number is NOT added to the skip list (it reopens).
// Runs inside the caller's ambient transaction. A row that is already gone is a no-op (idempotent undo).
export class DeleteManagedOccurrenceRowUseCase implements UseCaseWithParams<
  DeleteManagedOccurrenceRowInput,
  void
> {
  constructor(
    @Inject(MaterializationGate)
    private readonly materializationGate: MaterializationGate,
    @Inject(ResolveCardRowsPaidUseCase)
    private readonly resolveCardRowsPaidUseCase: ResolveCardRowsPaidUseCase,
    @Inject('IFinanceTransactionRepository')
    private readonly transactionRepository: IFinanceTransactionRepository,
  ) {}

  async execute(params: DeleteManagedOccurrenceRowInput): Promise<void> {
    const input = validate(DeleteManagedOccurrenceRowSchema, params);
    const row = await this.transactionRepository.findTransactionById(input.rowId);

    if (!row) {
      return;
    }
    if (!hasOwnerAccess(input.accessibleOwners, row)) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, row);

    const [resolved] = await this.resolveCardRowsPaidUseCase.execute({
      today: input.today,
      transactions: [row],
    });

    if (resolved.paid) {
      throw expenseRowPaidRefusal(row.id);
    }

    await this.transactionRepository.deleteTransaction(row.id);
    this.materializationGate.invalidate([row.ownerId]);
  }
}
