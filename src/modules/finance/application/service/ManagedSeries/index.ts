import { ConflictException, UnprocessableEntityException } from '@nestjs/common';

import RecurrenceEntity from '@finance/domain/entity/RecurrenceEntity';

// Spec 188: the refusals of the series a routine task drives (codes travel in the body, the API shapes the rest).
export const EXPENSE_CATEGORY_NOT_ALLOWED = 'EXPENSE_CATEGORY_NOT_ALLOWED';
export const EXPENSE_ROW_PAID = 'EXPENSE_ROW_PAID';
export const EXPENSE_SOURCE_NOT_ALLOWED = 'EXPENSE_SOURCE_NOT_ALLOWED';
export const SERIES_MANAGED_BY_ROUTINE = 'SERIES_MANAGED_BY_ROUTINE';

// FR 14: series-wide writes (and the delete of the open occurrence) belong to the task.
export function assertNotManaged(
  series: Pick<RecurrenceEntity, 'routineId' | 'routineManaged' | 'routineTaskId'>,
): void {
  if (series.routineManaged) {
    throw seriesManagedRefusal(series);
  }
}
// `EnsureTransactionConsistencyUseCase` answers the source and the category with plain messages; this names which one.
export function expenseConsistencyRefusal(error: unknown): unknown {
  const status = (error as { getStatus?: () => number }).getStatus?.();

  if (status === undefined || status >= 500) {
    return error;
  }

  const message = error instanceof Error ? error.message : '';
  const source = /account|credit card/i.test(message);

  return new UnprocessableEntityException({
    code: source ? EXPENSE_SOURCE_NOT_ALLOWED : EXPENSE_CATEGORY_NOT_ALLOWED,
    message: source ? 'The account or card is not allowed' : 'The category is not allowed',
    statusCode: 422,
  });
}
// FR 10: the row a DONE mark created was paid, so undoing the mark would hide a payment.
export function expenseRowPaidRefusal(rowId: string): ConflictException {
  return new ConflictException({
    code: EXPENSE_ROW_PAID,
    message: 'The expense was already paid',
    rowId,
    statusCode: 409,
  });
}
export function seriesManagedRefusal(
  series: Pick<RecurrenceEntity, 'routineId' | 'routineTaskId'>,
): UnprocessableEntityException {
  return new UnprocessableEntityException({
    code: SERIES_MANAGED_BY_ROUTINE,
    message: 'This series is managed by a routine task',
    routineId: series.routineId,
    statusCode: 422,
    taskId: series.routineTaskId,
  });
}
