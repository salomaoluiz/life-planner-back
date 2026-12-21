import { Inject } from '@nestjs/common';

import {
  ComputeCardInvoicesInput,
  ComputeCardInvoicesSchema,
} from '@finance/application/dto/ComputeCardInvoices';
import CreditCardEntity from '@finance/domain/entity/CreditCardEntity';
import {
  IFinanceInvoicePaymentRepository,
  IFinanceTransactionRepository,
} from '@finance/domain/repository';
import {
  inboxByInvoiceMonth,
  InboxInvoiceEntry,
  InboxProjectionItem,
} from '@finance/domain/service/InboxProjection';
import {
  calculateInvoices,
  CardInvoices,
  InvoicePaymentInfo,
  InvoiceTotal,
  trimSettledPrefix,
} from '@finance/domain/service/InvoiceCalculator';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface CardInvoiceData {
  card: CreditCardEntity;
  // Spec 166: the open "To record" items by the invoice month they land on (empty without items).
  inboxItems?: Map<string, InboxProjectionItem[]>;
  invoices: CardInvoices;
  payments: InvoicePaymentInfo[];
  totals: InvoiceTotal[];
}

// The invoices of several cards from ONE stored-totals query (spec 091) and ONE payments query (no per-card N+1).
export class ComputeCardInvoicesUseCase implements UseCaseWithParams<
  ComputeCardInvoicesInput,
  CardInvoiceData[]
> {
  constructor(
    @Inject('IFinanceInvoicePaymentRepository')
    private readonly invoicePaymentRepository: IFinanceInvoicePaymentRepository,
    @Inject('IFinanceTransactionRepository')
    private readonly transactionRepository: IFinanceTransactionRepository,
  ) {}

  async execute(params: ComputeCardInvoicesInput): Promise<CardInvoiceData[]> {
    const input = validate(ComputeCardInvoicesSchema, params);

    if (input.cards.length === 0) {
      return [];
    }

    const cardIds = input.cards.map((card) => card.id);
    const [sums, payments] = await Promise.all([
      this.transactionRepository.findInvoiceTotals(cardIds),
      this.invoicePaymentRepository.findByCardIds(cardIds),
    ]);

    return input.cards.map((card) => {
      const cardPayments = payments
        .filter((payment) => payment.creditCardId === card.id)
        .map((payment) => ({
          accountId: payment.accountId,
          accountName: payment.accountName,
          amount: payment.amount,
          method: payment.method,
          paidOn: payment.paidOn,
          referenceMonth: payment.invoiceMonth,
        }));
      const inboxByMonth = inboxByInvoiceMonth(
        input.inbox ?? [],
        card,
        new Set(cardPayments.map((payment) => payment.referenceMonth)),
      );
      const allTotals = withInbox(
        sums
          .filter((sum) => sum.creditCardId === card.id)
          .map((sum) => ({
            amount: sum.amount,
            earlyPaid: sum.earlyPaid,
            invoiceMonth: sum.invoiceMonth,
            projectedAmount: sum.projectedAmount,
            projectedCount: sum.projectedCount,
          })),
        inboxByMonth,
      );
      // Spec 091: the chain starts after the latest settled (paid) month before `fromMonth`.
      const totals = input.fromMonth
        ? trimSettledPrefix(allTotals, cardPayments, input.fromMonth)
        : allTotals;

      return {
        card,
        inboxItems: new Map([...inboxByMonth].map(([month, entry]) => [month, entry.items])),
        invoices: calculateInvoices(card, totals, cardPayments, input.today),
        payments: cardPayments,
        totals,
      };
    });
  }
}

// Spec 166 FR 9: open items count as projected rows of their invoice month, never in `amount` (net/total/amountDue).
function withInbox(totals: InvoiceTotal[], inbox: Map<string, InboxInvoiceEntry>): InvoiceTotal[] {
  if (inbox.size === 0) {
    return totals;
  }

  const merged = new Map(totals.map((total) => [total.invoiceMonth, total]));

  for (const [month, entry] of inbox) {
    const current = merged.get(month) ?? { amount: 0, invoiceMonth: month };

    merged.set(month, {
      ...current,
      inboxAmount: (current.inboxAmount ?? 0) + entry.amount,
      inboxCount: (current.inboxCount ?? 0) + entry.count,
      projectedAmount: (current.projectedAmount ?? 0) + entry.amount,
      projectedCount: (current.projectedCount ?? 0) + entry.count,
    });
  }

  return [...merged.values()].sort((a, b) => a.invoiceMonth.localeCompare(b.invoiceMonth));
}
