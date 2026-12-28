import { Injectable } from '@nestjs/common';

import { todayInSaoPaulo } from '@api/finance/v1/credit-card-today';
import { toInvoiceOutput } from '@api/finance/v1/credit-card.service';
import { InvoiceSplitApi, PayInvoiceApiInput } from '@api/finance/v1/dto/invoice.dto';
import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import {
  isStoredProjection,
  toProjectedInboxOutput,
} from '@api/finance/v1/inbox-projection-output';
import { SplitLookupsService } from '@api/finance/v1/split-lookups.service';
import { GetInboxProjectionUseCase } from '@finance/application/use-case/GetInboxProjectionUseCase';
import { GetInvoicesForListUseCase } from '@finance/application/use-case/GetInvoicesForListUseCase';
import { GetInvoiceUseCase, InvoiceDetail } from '@finance/application/use-case/GetInvoiceUseCase';
import { MaterializeRecurrencesUseCase } from '@finance/application/use-case/MaterializeRecurrencesUseCase';
import { PayInvoiceUseCase } from '@finance/application/use-case/PayInvoiceUseCase';
import { UndoInvoicePaymentUseCase } from '@finance/application/use-case/UndoInvoicePaymentUseCase';
import InvoicePaymentEntity from '@finance/domain/entity/InvoicePaymentEntity';
import { TransactionFilter } from '@finance/domain/entity/TransactionFilter';
import { SystemCategoryKey } from '@finance/domain/enum';

function toCreditKind(systemKey: null | SystemCategoryKey) {
  if (systemKey === SystemCategoryKey.CARD_REFUND) {
    return 'REFUND' as const;
  }

  return systemKey === SystemCategoryKey.CARD_EARLY_PAYMENT
    ? ('EARLY_PAYMENT' as const)
    : ('PREPAYMENT_DISCOUNT' as const);
}
function toDetailOutput(
  { card, credits, filtered, inbox, invoice, purchaseCount, purchases }: InvoiceDetail,
  splits: Record<string, InvoiceSplitApi> = {},
) {
  return {
    ...filtered,
    card: {
      color: card.color,
      id: card.id,
      lastDigits: card.lastDigits,
      owner: card.owner,
      ownerId: card.ownerId,
      title: card.title,
    },
    credits: credits.map((credit) => ({
      accountId: credit.paidFromAccountId,
      accountName: credit.paidFromAccountName,
      date: credit.date,
      description: credit.description,
      id: credit.id,
      kind: toCreditKind(credit.category.systemKey),
      method: credit.paymentMethod,
      refundedName: credit.refundedName,
      refundedPlanId: credit.refundedPlanId,
      refundedTransactionId: credit.refundedTransactionId,
      value: credit.value,
    })),
    ...(inbox.length > 0
      ? { inbox: inbox.filter(isStoredProjection).map((item) => toProjectedInboxOutput(item)) }
      : {}),
    invoice: toInvoiceOutput(invoice),
    purchaseCount,
    purchases: purchases.map((purchase) => ({
      category: purchase.category.name,
      categoryIcon: purchase.category.icon,
      categoryIconColor: purchase.category.iconColor,
      categoryId: purchase.categoryId,
      date: purchase.date,
      description: purchase.description,
      descriptionInherited: purchase.descriptionInherited ? (true as const) : undefined,
      id: purchase.id,
      installmentCount: purchase.installmentCount,
      installmentNumber: purchase.installmentNumber,
      notes: purchase.notes,
      ownerId: purchase.ownerId,
      prepaid: purchase.prepaymentId !== null,
      projected: purchase.projected ? true : undefined,
      recurrenceId: purchase.recurrenceId ?? undefined,
      splitId: purchase.splitId ?? undefined,
      splitPosition: purchase.splitPosition ?? undefined,
      value: purchase.value,
    })),
    splits: Object.keys(splits).length > 0 ? splits : undefined,
  };
}
function toPaymentOutput(payment: InvoicePaymentEntity) {
  return {
    accountId: payment.accountId,
    accountName: payment.accountName,
    amount: payment.amount,
    creditCardId: payment.creditCardId,
    invoiceMonth: payment.invoiceMonth,
    method: payment.method,
    paidOn: payment.paidOn,
  };
}

export { toDetailOutput };

@Injectable()
export class InvoiceService {
  constructor(
    private readonly financeAccessService: FinanceAccessService,
    private readonly getInboxProjectionUseCase: GetInboxProjectionUseCase,
    private readonly getInvoiceUseCase: GetInvoiceUseCase,
    private readonly getInvoicesForListUseCase: GetInvoicesForListUseCase,
    private readonly materializeRecurrencesUseCase: MaterializeRecurrencesUseCase,
    private readonly payInvoiceUseCase: PayInvoiceUseCase,
    private readonly splitLookupsService: SplitLookupsService,
    private readonly undoInvoicePaymentUseCase: UndoInvoicePaymentUseCase,
  ) {}

  async findForList(
    userId: string,
    month: string | undefined,
    ownerIds?: string[],
    today?: string,
    filter?: TransactionFilter,
    includeInbox = true,
  ) {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    const resolved = today ?? todayInSaoPaulo();

    await this.materializeRecurrencesUseCase.execute({
      accessibleOwners,
      ownerIds,
      today: resolved,
    });

    const inbox = await this.getInboxProjectionUseCase.execute({
      accessibleOwners,
      currency: filter?.currency,
      includeInbox,
      ownerIds,
      today: resolved,
    });
    const details = await this.getInvoicesForListUseCase.execute({
      accessibleOwners,
      filter,
      inbox,
      month,
      ownerIds,
      today: resolved,
    });

    const splits = await this.splitLookupsService.forInvoices(accessibleOwners, details);

    return details.map((detail, index) => toDetailOutput(detail, splits[index]));
  }

  async findOne(
    userId: string,
    creditCardId: string,
    invoiceMonth: string,
    today?: string,
    includeInbox = true,
  ) {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    const resolved = today ?? todayInSaoPaulo();

    await this.materializeRecurrencesUseCase.execute({ accessibleOwners, today: resolved });

    const inbox = await this.getInboxProjectionUseCase.execute({
      accessibleOwners,
      includeInbox,
      today: resolved,
    });
    const detail = await this.getInvoiceUseCase.execute({
      accessibleOwners,
      creditCardId,
      inbox,
      invoiceMonth,
      today: resolved,
    });
    const [splits] = await this.splitLookupsService.forInvoices(accessibleOwners, [detail]);

    return toDetailOutput(detail, splits);
  }

  async pay(
    userId: string,
    creditCardId: string,
    invoiceMonth: string,
    input: PayInvoiceApiInput,
    today?: string,
  ) {
    const accessibleOwners = await this.financeAccessService.resolve(userId);
    const resolvedToday = today ?? todayInSaoPaulo();

    return toPaymentOutput(
      await this.payInvoiceUseCase.execute({
        accessibleOwners,
        accountId: input.accountId,
        creditCardId,
        invoiceMonth,
        method: input.method,
        paidOn: input.paidOn ?? resolvedToday,
        today: resolvedToday,
      }),
    );
  }

  async undo(userId: string, creditCardId: string, invoiceMonth: string): Promise<void> {
    const accessibleOwners = await this.financeAccessService.resolve(userId);

    await this.undoInvoicePaymentUseCase.execute({ accessibleOwners, creditCardId, invoiceMonth });
  }
}
