import { Inject, UnprocessableEntityException } from '@nestjs/common';

import {
  ConfirmEstimatedAmountsInput,
  ConfirmEstimatedAmountsSchema,
} from '@finance/application/dto/ConfirmEstimatedAmounts';
import { hasOwnerAccess, OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  ConfirmedAmount,
  ConfirmItemErrorCode,
  ConfirmRow,
  ConfirmWrite,
} from '@finance/domain/entity/TripClosing';
import { IFinanceTripClosingRepository } from '@finance/domain/repository';
import { baseFromRate, confirmValue } from '@finance/domain/service/InvoiceCheck';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

interface ItemError {
  code: ConfirmItemErrorCode;
  id: string;
}

function refusalOf(row: ConfirmRow, owners: OwnerAccess[]): ConfirmItemErrorCode | undefined {
  if (!hasOwnerAccess(owners, row)) {
    return 'FORBIDDEN_ROW';
  }
  if (owners.find((owner) => owner.ownerId === row.ownerId)?.archived) {
    return 'ARCHIVED_FAMILY';
  }

  return row.amountEstimated ? undefined : 'NOT_ESTIMATED';
}

// Spec 163 FR 11/12: confirms (or accepts) the estimates of one invoice in one call. Every item is checked first and
// all the failures are answered together; the write itself is all or nothing in the repository.
export class ConfirmEstimatedAmountsUseCase implements UseCaseWithParams<
  ConfirmEstimatedAmountsInput,
  ConfirmedAmount[]
> {
  constructor(
    @Inject('IFinanceTripClosingRepository')
    private readonly closingRepository: IFinanceTripClosingRepository,
  ) {}

  async execute(params: ConfirmEstimatedAmountsInput): Promise<ConfirmedAmount[]> {
    const input = validate(ConfirmEstimatedAmountsSchema, params);
    const needsIof = input.items.some((item) => item.accept !== true);

    if (needsIof && input.iofBp === undefined) {
      throw new UnprocessableEntityException({
        code: 'IOF_REQUIRED',
        message: 'The IOF is required',
        statusCode: 422,
      });
    }

    const rows = new Map(
      (await this.closingRepository.findConfirmRows(input.items.map((item) => item.id))).map(
        (row) => [row.id, row],
      ),
    );
    const errors: ItemError[] = [];
    const writes: ConfirmWrite[] = [];

    for (const item of input.items) {
      const row = rows.get(item.id);
      if (!row) {
        errors.push({ code: 'NOT_FOUND', id: item.id });
        continue;
      }

      const code = refusalOf(row, input.accessibleOwners);

      if (code) {
        errors.push({ code, id: item.id });
        continue;
      }

      if (item.accept) {
        writes.push({ accept: true, id: item.id, iofAmount: null, value: 0 });
        continue;
      }

      if (
        item.rate !== undefined &&
        (row.originalAmount === null || row.originalCurrency === null)
      ) {
        errors.push({ code: 'NO_ORIGINAL_AMOUNT', id: item.id });
        continue;
      }

      const base =
        item.rate !== undefined
          ? baseFromRate(row.originalAmount as number, row.originalCurrency as string, item.rate)
          : (item.base as number);

      if (base <= 0) {
        errors.push({ code: 'VALUE_NOT_POSITIVE', id: item.id });
        continue;
      }

      const checked = confirmValue(base, input.iofBp as number);

      writes.push({ accept: false, id: item.id, iofAmount: checked.iof, value: checked.value });
    }

    if (errors.length > 0) {
      throw new UnprocessableEntityException({
        code: 'CONFIRM_ITEMS_INVALID',
        errors,
        message: 'Some expenses could not be confirmed',
        statusCode: 422,
      });
    }

    return this.closingRepository.confirmAmounts(writes);
  }
}
