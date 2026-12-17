import TransactionEntity from '@finance/domain/entity/TransactionEntity';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { minorUnitDigits } from '@finance/domain/service/CurrencyMinorUnits';

export type CsvFormat = 'BR' | 'INTL';
export type CsvLanguage = 'en-US' | 'pt-BR';
export interface ExportRow {
  // `Parent > Child`; system categories use their localized label.
  categoryPath: string;
  // "Personal" (localized) or the family name.
  belongsTo: string;
  // Spec 119 FR 37: the code (`G1`, `G2`, ...) shared by the parts of one split in the file.
  splitGroup?: string;
  // Spec 144 rule 22: the name of the trip the row belongs to.
  transaction: TransactionEntity;
  tripName?: string;
}

// Spec 047 FR 5: the columns, in this order, in the app language.
export const TRANSACTION_CSV_HEADERS: Record<CsvLanguage, string[]> = {
  'en-US': [
    'Date',
    'Description',
    'Type',
    'Amount',
    'Currency',
    'Category',
    'Account',
    'Card',
    'Invoice',
    'Paid',
    'Tags',
    'Belongs to',
    'Installment',
    'Recurring',
    'Notes',
    'Transfer ID',
    'Split group',
    'Trip',
    'Original amount',
    'Original currency',
    'Rate',
    'Estimated',
    'IOF',
  ],
  'pt-BR': [
    'Data',
    'Descrição',
    'Tipo',
    'Valor',
    'Moeda',
    'Categoria',
    'Conta',
    'Cartão',
    'Fatura',
    'Pago',
    'Tags',
    'Pertence a',
    'Parcela',
    'Recorrente',
    'Notas',
    'ID da transferência',
    'Grupo',
    'Viagem',
    'Valor original',
    'Moeda original',
    'Cotação',
    'Estimado',
    'IOF',
  ],
};

export const SYSTEM_CATEGORY_LABELS: Record<CsvLanguage, Record<SystemCategoryKey, string>> = {
  'en-US': {
    [SystemCategoryKey.BALANCE_ADJUSTMENT]: 'Balance adjustment',
    [SystemCategoryKey.CARD_EARLY_PAYMENT]: 'Early payment',
    [SystemCategoryKey.CARD_REFUND]: 'Card refund',
    [SystemCategoryKey.INSTALLMENT_PREPAYMENT_DISCOUNT]: 'Prepayment discount',
    [SystemCategoryKey.INVESTMENT_CONTRIBUTION]: 'Investment contribution',
    [SystemCategoryKey.INVESTMENT_REDEMPTION]: 'Investment redemption',
    [SystemCategoryKey.INVOICE_PAYMENT]: 'Invoice payment',
    [SystemCategoryKey.SPLIT_ADJUSTMENT]: 'Discount/adjustment',
    [SystemCategoryKey.TRANSFER_FEE]: 'Transfer fees',
    [SystemCategoryKey.TRANSFER_IN]: 'Transfer in',
    [SystemCategoryKey.TRANSFER_OUT]: 'Transfer out',
    [SystemCategoryKey.TRIP_SETTLEMENT_IN]: 'Trip settlement',
    [SystemCategoryKey.TRIP_SETTLEMENT_OUT]: 'Trip settlement',
  },
  'pt-BR': {
    [SystemCategoryKey.BALANCE_ADJUSTMENT]: 'Ajuste de saldo',
    [SystemCategoryKey.CARD_EARLY_PAYMENT]: 'Pagamento antecipado',
    [SystemCategoryKey.CARD_REFUND]: 'Estorno no cartão',
    [SystemCategoryKey.INSTALLMENT_PREPAYMENT_DISCOUNT]: 'Desconto de antecipação',
    [SystemCategoryKey.INVESTMENT_CONTRIBUTION]: 'Aporte em investimento',
    [SystemCategoryKey.INVESTMENT_REDEMPTION]: 'Resgate de investimento',
    [SystemCategoryKey.INVOICE_PAYMENT]: 'Pagamento de fatura',
    [SystemCategoryKey.SPLIT_ADJUSTMENT]: 'Desconto/ajuste',
    [SystemCategoryKey.TRANSFER_FEE]: 'Tarifas de transferência',
    [SystemCategoryKey.TRANSFER_IN]: 'Transferência recebida',
    [SystemCategoryKey.TRANSFER_OUT]: 'Transferência enviada',
    [SystemCategoryKey.TRIP_SETTLEMENT_IN]: 'Acerto de viagem',
    [SystemCategoryKey.TRIP_SETTLEMENT_OUT]: 'Acerto de viagem',
  },
};

const WORDS: Record<
  CsvLanguage,
  { expense: string; income: string; no: string; personal: string; yes: string }
> = {
  'en-US': { expense: 'Expense', income: 'Income', no: 'No', personal: 'Personal', yes: 'Yes' },
  'pt-BR': { expense: 'Despesa', income: 'Receita', no: 'Não', personal: 'Pessoal', yes: 'Sim' },
};

export function csvFilename(from: string, to: string, lang: CsvLanguage): string {
  return `${lang === 'pt-BR' ? 'transacoes' : 'transactions'}-${from}_${to}.csv`;
}

// Always 2 decimals, no thousands separator (BR: comma, INTL: point).
export function formatCsvAmount(cents: number, format: CsvFormat): string {
  const absolute = Math.abs(cents);
  // Only the "Desconto/ajuste" part of a split may be negative (spec 119 FR 11): it keeps its sign.
  const text = `${cents < 0 ? '-' : ''}${Math.trunc(absolute / 100)}.${String(absolute % 100).padStart(2, '0')}`;

  return format === 'BR' ? text.replace('.', ',') : text;
}

// `YYYY-MM-DD` → `dd/mm/yyyy` (BR) or unchanged (INTL).
export function formatCsvDate(date: string, format: CsvFormat): string {
  const [year, month, day] = date.split('-');

  return format === 'BR' ? `${day}/${month}/${year}` : date;
}
export function localizedPersonal(lang: CsvLanguage): string {
  return WORDS[lang].personal;
}
// Spec 145 rule 17: original amount (in its currency's minor units), its currency, the entry rate and the estimated flag.
export function toCsvRow(row: ExportRow, format: CsvFormat, lang: CsvLanguage): string[] {
  const words = WORDS[lang];
  const { transaction } = row;
  function yesNo(value: boolean): string {
    return value ? words.yes : words.no;
  }

  return [
    formatCsvDate(transaction.date, format),
    transaction.description,
    transaction.type === TransactionType.INCOME ? words.income : words.expense,
    formatCsvAmount(transaction.value, format),
    transaction.currency,
    row.categoryPath,
    transaction.account?.name ?? '',
    transaction.creditCard?.title ?? '',
    transaction.invoiceMonth
      ? `${transaction.invoiceMonth.slice(5)}/${transaction.invoiceMonth.slice(0, 4)}`
      : '',
    yesNo(transaction.paid),
    transaction.tags.map((tag) => tag.name).join(' | '),
    row.belongsTo,
    transaction.installmentNumber !== null && transaction.installmentCount !== null
      ? `${transaction.installmentNumber}/${transaction.installmentCount}`
      : '',
    yesNo(transaction.recurrenceId !== null),
    transaction.notes ?? '',
    transaction.transferId ?? '',
    row.splitGroup ?? '',
    row.tripName ?? '',
    ...localColumns(transaction, format, yesNo),
    iofColumn(transaction, format),
  ];
}

// Spec 163 FR 26: the IOF stored with a confirmed estimate (BRL), empty when null; the import ignores it.
function iofColumn(transaction: TransactionEntity, format: CsvFormat): string {
  if (transaction.iofAmount === null) {
    return '';
  }

  const text = (transaction.iofAmount / 100).toFixed(2);

  return format === 'BR' ? text.replace('.', ',') : text;
}
function localColumns(
  transaction: TransactionEntity,
  format: CsvFormat,
  yesNo: (value: boolean) => string,
): string[] {
  const { local } = transaction;

  if (!local) {
    return ['', '', '', ''];
  }

  const digits = minorUnitDigits(local.originalCurrency);
  const amount = (local.originalAmount / 10 ** digits).toFixed(digits);
  function separate(text: string): string {
    return format === 'BR' ? text.replace('.', ',') : text;
  }

  return [
    separate(amount),
    local.originalCurrency,
    separate(local.fxRate),
    yesNo(transaction.amountEstimated),
  ];
}
