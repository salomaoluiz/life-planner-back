import { Injectable } from '@nestjs/common';

import {
  CreateTransferApiInput,
  TransferOutputItem,
  TransferWithRows,
  UpdateTransferApiInput,
} from '@api/finance/v1/dto/transfer.dto';
import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { resolveToday } from '@api/finance/v1/finance-query';
import { toTransactionItem, toTransactionLookups } from '@api/finance/v1/transaction.service';
import { TransferLookupsService } from '@api/finance/v1/transfer-lookups.service';
import { TripLinkService } from '@api/finance/v1/trip-link.service';
import { AssertGoalItemUseCase } from '@finance/application/use-case/AssertGoalItemUseCase';
import { CreateTransferUseCase } from '@finance/application/use-case/CreateTransferUseCase';
import { DeleteTransferUseCase } from '@finance/application/use-case/DeleteTransferUseCase';
import { GetTransactionByIdUseCase } from '@finance/application/use-case/GetTransactionByIdUseCase';
import { GetTransferUseCase } from '@finance/application/use-case/GetTransferUseCase';
import { SyncGoalItemsUseCase } from '@finance/application/use-case/SyncGoalItemsUseCase';
import { UpdateTransferUseCase } from '@finance/application/use-case/UpdateTransferUseCase';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import TransferEntity from '@finance/domain/entity/TransferEntity';
import { InstallmentEditScope } from '@finance/domain/enum';
import { computeRate } from '@finance/domain/service/TransferRate';

function toTransferItem(transfer: TransferEntity): TransferOutputItem {
  return {
    amountIn: transfer.amountIn,
    amountOut: transfer.amountOut,
    currencyIn: transfer.currencyIn as TransferOutputItem['currencyIn'],
    currencyOut: transfer.currencyOut as TransferOutputItem['currencyOut'],
    dateIn: transfer.dateIn,
    dateOut: transfer.dateOut,
    description: transfer.description,
    fee: transfer.fee ?? undefined,
    fromAccountId: transfer.fromAccountId ?? undefined,
    id: transfer.id,
    notes: transfer.notes ?? undefined,
    occurrenceNumber: transfer.occurrenceNumber ?? undefined,
    paid: transfer.paid,
    // Only a transfer between different currencies has a rate worth showing.
    rate:
      transfer.currencyIn === transfer.currencyOut
        ? undefined
        : (computeRate(transfer.amountOut, transfer.amountIn) ?? undefined),
    recurrenceId: transfer.recurrenceId ?? undefined,
    toAccountId: transfer.toAccountId ?? undefined,
  };
}

export { toTransferItem };

@Injectable()
export class TransferService {
  constructor(
    private readonly tripLinkService: TripLinkService,
    private readonly assertGoalItemUseCase: AssertGoalItemUseCase,
    private readonly syncGoalItemsUseCase: SyncGoalItemsUseCase,
    private readonly createTransferUseCase: CreateTransferUseCase,
    private readonly deleteTransferUseCase: DeleteTransferUseCase,
    private readonly financeAccessService: FinanceAccessService,
    private readonly getTransactionByIdUseCase: GetTransactionByIdUseCase,
    private readonly getTransferUseCase: GetTransferUseCase,
    private readonly transferLookupsService: TransferLookupsService,
    private readonly updateTransferUseCase: UpdateTransferUseCase,
  ) {}

  async create(
    userId: string,
    input: CreateTransferApiInput,
    today?: string,
  ): Promise<TransferWithRows> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const { inboxItemId, tripId, ...fields } = input;
    // Spec 168 FR 17: a transfer recorded from a GOAL item must come from an OPEN item the caller can write.
    const goalId = inboxItemId
      ? await this.assertGoalItemUseCase.execute({
          accessibleOwners,
          id: inboxItemId,
          operation: 'TRANSFER',
        })
      : undefined;
    const transfer = await this.createTransferUseCase.execute({
      ...fields,
      ...(await this.tripLinkService.resolve(accessibleOwners, tripId)),
      accessibleOwners,
      requesterId: userId,
      today: resolveToday(today),
    });

    // The item is never marked recorded by the create itself: the recalculation lowers or completes it, in the same
    // ambient transaction the route's `@RecordsActivity` opened.
    if (goalId) {
      await this.syncGoalItemsUseCase.execute({ goalIds: [goalId], today: resolveToday(today) });
    }

    return this.toResponse(accessibleOwners, transfer);
  }

  async delete(userId: string, id: string, scope?: InstallmentEditScope): Promise<void> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    await this.deleteTransferUseCase.execute({ accessibleOwners, id, scope });
  }

  async findById(userId: string, id: string): Promise<TransferWithRows> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const transfer = await this.getTransferUseCase.execute({ accessibleOwners, id });

    return this.toResponse(accessibleOwners, transfer);
  }

  private async toResponse(
    accessibleOwners: OwnerAccess[],
    transfer: TransferEntity,
  ): Promise<TransferWithRows> {
    const rows = await Promise.all(
      transfer.rowIds.map(async (id) =>
        this.getTransactionByIdUseCase.execute({ accessibleOwners, id }),
      ),
    );

    return {
      item: toTransferItem(transfer),
      lookups: await this.transferLookupsService.attach(
        accessibleOwners,
        rows,
        toTransactionLookups(rows),
      ),
      rows: rows.map((row) => toTransactionItem(row)),
    };
  }

  async update(
    userId: string,
    id: string,
    input: UpdateTransferApiInput,
  ): Promise<TransferWithRows> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const transfer = await this.updateTransferUseCase.execute({ ...input, accessibleOwners, id });

    return this.toResponse(accessibleOwners, transfer);
  }
}
