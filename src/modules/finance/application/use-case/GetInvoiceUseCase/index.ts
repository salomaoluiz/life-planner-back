import { Inject, NotFoundException } from '@nestjs/common';

import { GetInvoiceInput, GetInvoiceSchema } from '@finance/application/dto/GetInvoice';
import { ComputeCardInvoicesUseCase } from '@finance/application/use-case/ComputeCardInvoicesUseCase';
import CreditCardEntity from '@finance/domain/entity/CreditCardEntity';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import TransactionEntity from '@finance/domain/entity/TransactionEntity';
import { TransactionType } from '@finance/domain/enum';
import {
  IFinanceCreditCardRepository,
  IFinanceTransactionRepository,
} from '@finance/domain/repository';
import { InboxProjectionItem } from '@finance/domain/service/InboxProjection';
import { buildInvoiceFor, Invoice } from '@finance/domain/service/InvoiceCalculator';
import { countPurchases } from '@finance/domain/service/InvoicePurchaseCount';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface InvoiceDetail {
  card: CreditCardEntity;
  // Refunds, prepayment discounts and early payments of the invoice (spec 032).
  credits: TransactionEntity[];
  // Spec 045: set when the list was filtered; `purchases` and `credits` then hold only the matching rows.
  filtered?: { filteredTotal: number; matchedCount: number; purchaseCount: number };
  // Spec 166: the open "To record" items on this invoice (already inside `invoice.projected*`).
  inbox: InboxProjectionItem[];
  invoice: Invoice;
  // Spec 130 FR 4: a split counts once. Filtered: the count of the whole invoice is in `filtered.purchaseCount`.
  purchaseCount: number;
  purchases: TransactionEntity[];
}

// Splits the rows stored on one invoice: expenses are purchases, income rows are credits.
export class GetInvoiceUseCase implements UseCaseWithParams<GetInvoiceInput, InvoiceDetail> {
  constructor(
    @Inject(ComputeCardInvoicesUseCase)
    private readonly computeCardInvoicesUseCase: ComputeCardInvoicesUseCase,
    @Inject('IFinanceCreditCardRepository')
    private readonly creditCardRepository: IFinanceCreditCardRepository,
    @Inject('IFinanceTransactionRepository')
    private readonly transactionRepository: IFinanceTransactionRepository,
  ) {}

  async execute(params: GetInvoiceInput): Promise<InvoiceDetail> {
    const input = validate(GetInvoiceSchema, params);

    const card = await this.creditCardRepository.findCreditCardById(input.creditCardId);

    if (!card || !hasOwnerAccess(input.accessibleOwners, card)) {
      throw new NotFoundException();
    }

    const [[data], rows] = await Promise.all([
      this.computeCardInvoicesUseCase.execute({
        cards: [card],
        inbox: input.inbox,
        today: input.today,
      }),
      this.transactionRepository.findCardPurchases([
        { creditCardId: card.id, invoiceMonth: input.invoiceMonth },
      ]),
    ]);

    return {
      card,
      ...splitInvoiceRows(rows),
      inbox: data.inboxItems?.get(input.invoiceMonth) ?? [],
      invoice: buildInvoiceFor(card, input.invoiceMonth, data.totals, data.payments, input.today),
      purchaseCount: countPurchases(rows),
    };
  }
}

export function splitInvoiceRows(rows: TransactionEntity[]) {
  return {
    credits: rows.filter((row) => row.type === TransactionType.INCOME),
    purchases: rows.filter((row) => row.type === TransactionType.EXPENSE),
  };
}
