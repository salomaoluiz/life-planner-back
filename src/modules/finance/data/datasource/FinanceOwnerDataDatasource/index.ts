import { Injectable } from '@nestjs/common';

import {
  invoiceTotalsKeysWhere,
  refreshCardInvoiceTotals,
} from '@finance/data/datasource/cardInvoiceTotals';
import {
  DeleteAllByOwnerDatasourceParams,
  IFinanceOwnerDataDatasource,
} from '@finance/data/repository/datasource/IFinanceOwnerDataDatasource';
import { SYSTEM_CATEGORY_IDS } from '@finance/domain/entity/SystemCategory';
import { SystemCategoryKey } from '@finance/domain/enum';
import { Database } from '@shared/infra/db/Database';

@Injectable()
export class FinanceOwnerDataDatasource implements IFinanceOwnerDataDatasource {
  constructor(private readonly db: Database) {}

  // Rows that point at others go first: early payments owed to this owner's debit rows (they may belong to a card
  // of another owner), refunds and early payments, the prepayments (the record and its discount row point at each
  // other), the payments (they point at transactions, cards and accounts), then transactions, installment plans,
  // split headers, cards; a category's children cascade, and deleting by owner removes them anyway.
  async deleteAllByOwner(params: DeleteAllByOwnerDatasourceParams): Promise<number> {
    const where = { owner: params.owner, owner_id: params.owner_id };

    return this.db.client.$transaction(async (tx) => {
      // Spec 090: rows of this owner that sit on a card of ANOTHER owner keep that card's stored totals in sync;
      // the cards of this owner take their totals with them (FK cascade).
      const foreignKeys = await invoiceTotalsKeysWhere(tx, {
        credit_card: { is: { NOT: where } },
        OR: [{ paid_from_transaction: { is: where } }, where],
      });
      const counts = [
        // Spec 165: inbox items, reinvestment settings and the inbox versions belong to the owner too.
        await tx.financeInboxItem.deleteMany({ where }),
        // Spec 167: financings (fees and events cascade) point at accounts and categories (Restrict), so they go first.
        await tx.financialFinancing.deleteMany({ where }),
        // Spec 168: goals (sources, months and their inbox items cascade); origin accounts are SetNull and the source
        // accounts and assets cascade, so the order only matters for readability.
        await tx.financeGoal.deleteMany({ where }),
        await tx.investmentReinvestmentSettings.deleteMany({ where }),
        await tx.financeInboxVersion.deleteMany({ where }),
        await tx.financialTransaction.deleteMany({
          where: { paid_from_transaction: { is: where } },
        }),
        await tx.financialTransaction.deleteMany({
          where: {
            ...where,
            category_id: {
              in: [
                SYSTEM_CATEGORY_IDS[SystemCategoryKey.CARD_REFUND],
                SYSTEM_CATEGORY_IDS[SystemCategoryKey.CARD_EARLY_PAYMENT],
              ],
            },
          },
        }),
        await tx.financialInstallmentPrepayment.updateMany({
          data: { discount_transaction_id: null },
          where,
        }),
        await tx.financialTransaction.deleteMany({
          where: { ...where, prepayment_id: { not: null } },
        }),
        await tx.financialInstallmentPrepayment.deleteMany({ where }),
        await tx.financialInvoicePayment.deleteMany({ where }),
        await tx.financialTransaction.deleteMany({ where }),
        await refreshCardInvoiceTotals(tx, foreignKeys).then(() => ({ count: 0 })),
        // Spec 119 / fix-11: the split headers point (Restrict) at accounts, cards and recurrences, and their part
        // rows are ordinary transactions already deleted above, so the headers go before all three.
        await tx.financialSplit.deleteMany({ where }),
        // fix-11: a transfer has no owner column and its transactions are gone by now; the ones left empty on an
        // account or recurrence of this owner go before the recurrence (Restrict). A transfer whose other side still
        // holds a transaction (another owner) stays, its account link is SetNull.
        await tx.financialTransfer.deleteMany({
          where: {
            OR: [
              { from_account: { is: where } },
              { to_account: { is: where } },
              { recurrence: { is: where } },
            ],
            transactions: { none: {} },
          },
        }),
        await tx.financialRecurrence.deleteMany({ where }),
        await tx.financialInstallmentPlan.deleteMany({ where }),
        await tx.financialCreditCard.deleteMany({ where }),
        await tx.financialCategory.deleteMany({ where }),
        // Spec 043: the links cascade; an ALL tag is owned by its creator's Personal scope, so it goes with the user.
        await tx.financialTag.deleteMany({ where }),
        await tx.financialAccount.deleteMany({ where }),
      ];

      return counts.reduce((total, result) => total + result.count, 0);
    });
  }
}
