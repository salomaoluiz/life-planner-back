import TransactionEntityFixture from '@finance/domain/entity/mocks/TransactionEntity.fixture';
import TransactionEntity from '@finance/domain/entity/TransactionEntity';
import { TransactionType } from '@finance/domain/enum';

import {
  csvFilename,
  formatCsvAmount,
  formatCsvDate,
  SYSTEM_CATEGORY_LABELS,
  toCsvRow,
  TRANSACTION_CSV_HEADERS,
} from './index';

function make(overrides: Partial<TransactionEntity>): TransactionEntity {
  return { ...new TransactionEntityFixture().build(), ...overrides };
}

describe('formatCsvAmount', () => {
  it('SHOULD use a comma in BR and a point in INTL, always with 2 decimals', () => {
    expect(formatCsvAmount(31240, 'BR')).toBe('312,40');
    expect(formatCsvAmount(31240, 'INTL')).toBe('312.40');
    expect(formatCsvAmount(5, 'INTL')).toBe('0.05');
    expect(formatCsvAmount(520000, 'BR')).toBe('5200,00');
  });
});

describe('formatCsvDate', () => {
  it('SHOULD write dd/mm/yyyy in BR and yyyy-mm-dd in INTL', () => {
    expect(formatCsvDate('2026-10-02', 'BR')).toBe('02/10/2026');
    expect(formatCsvDate('2026-10-02', 'INTL')).toBe('2026-10-02');
  });
});

describe('headers and labels', () => {
  it('SHOULD have 23 headers per language and a label for every system category', () => {
    expect(TRANSACTION_CSV_HEADERS['pt-BR']).toHaveLength(23);
    expect(TRANSACTION_CSV_HEADERS['en-US']).toHaveLength(23);
    expect(Object.keys(SYSTEM_CATEGORY_LABELS['pt-BR'])).toHaveLength(13);
  });

  it('SHOULD name the file by language', () => {
    expect(csvFilename('2026-01-01', '2026-12-31', 'pt-BR')).toBe(
      'transacoes-2026-01-01_2026-12-31.csv',
    );
    expect(csvFilename('2026-01-01', '2026-12-31', 'en-US')).toBe(
      'transactions-2026-01-01_2026-12-31.csv',
    );
  });
});

describe('toCsvRow', () => {
  it('SHOULD write an account row', () => {
    const transaction = make({
      creditCard: null,
      creditCardId: null,
      currency: 'BRL',
      date: '2026-10-02',
      description: 'Supermercado',
      installmentCount: null,
      installmentNumber: null,
      invoiceMonth: null,
      paid: true,
      recurrenceId: null,
      tags: [{ id: 't1', name: 'fixo' }],
      type: TransactionType.EXPENSE,
      value: 31240,
    });
    const row = toCsvRow(
      { belongsTo: 'Pessoal', categoryPath: 'Casa > Mercado', transaction },
      'BR',
      'pt-BR',
    );

    expect(row[0]).toBe('02/10/2026');
    expect(row.slice(1, 6)).toEqual(['Supermercado', 'Despesa', '312,40', 'BRL', 'Casa > Mercado']);
    expect(row[6]).toBe(transaction.account?.name ?? '');
    expect(row.slice(7)).toEqual([
      '',
      '',
      'Sim',
      'fixo',
      'Pessoal',
      '',
      'Não',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ]);
  });

  it('SHOULD write a card purchase with its invoice, installment and recurrence', () => {
    const transaction = make({
      account: null,
      accountId: null,
      creditCard: { color: '#fff', id: 'c1', title: 'Visa' },
      creditCardId: 'c1',
      installmentCount: 10,
      installmentNumber: 3,
      invoiceMonth: '2026-11',
      paid: false,
      recurrenceId: 'r1',
      tags: [
        { id: 'a', name: 'a' },
        { id: 'b', name: 'b' },
      ],
    });
    const row = toCsvRow({ belongsTo: 'Family', categoryPath: 'X', transaction }, 'INTL', 'en-US');

    expect(row.slice(6)).toEqual([
      '',
      'Visa',
      '11/2026',
      'No',
      'a | b',
      'Family',
      '3/10',
      'Yes',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ]);
  });
});

describe('notes column (spec 059)', () => {
  it('SHOULD put Notes / Notas right before the Transfer ID column', () => {
    expect(TRANSACTION_CSV_HEADERS['en-US'].slice(-9)[0]).toBe('Notes');
    expect(TRANSACTION_CSV_HEADERS['pt-BR'].slice(-9)[0]).toBe('Notas');
  });

  it('SHOULD write the notes before the transfer id, with line breaks, and leave it empty when null', () => {
    const noted = make({ notes: 'Casa\nAeroporto' });
    const plain = make({ notes: null });
    const args = { belongsTo: 'Pessoal', categoryPath: 'X' };

    expect(toCsvRow({ ...args, transaction: noted }, 'BR', 'pt-BR').slice(-9)[0]).toBe(
      'Casa\nAeroporto',
    );
    expect(toCsvRow({ ...args, transaction: plain }, 'BR', 'pt-BR').slice(-9)[0]).toBe('');
  });
});

describe('transfer id column (spec 098)', () => {
  it('SHOULD put Transfer ID / ID da transferência right before the Split group column', () => {
    expect(TRANSACTION_CSV_HEADERS['en-US'].slice(-8)[0]).toBe('Transfer ID');
    expect(TRANSACTION_CSV_HEADERS['pt-BR'].slice(-8)[0]).toBe('ID da transferência');
  });

  it('SHOULD write the transfer id of a transfer row AND leave it empty for the others', () => {
    const args = { belongsTo: 'Pessoal', categoryPath: 'X' };

    expect(
      toCsvRow({ ...args, transaction: make({ transferId: 'transfer-1' }) }, 'BR', 'pt-BR').slice(
        -8,
      )[0],
    ).toBe('transfer-1');
    expect(
      toCsvRow({ ...args, transaction: make({ transferId: null }) }, 'BR', 'pt-BR').slice(-8)[0],
    ).toBe('');
  });
});

describe('split group column (spec 119 FR 37)', () => {
  const args = { belongsTo: 'Pessoal', categoryPath: 'X' };

  it('SHOULD put Split group / Grupo right before the Trip column', () => {
    expect(TRANSACTION_CSV_HEADERS['en-US'].slice(-7)[0]).toBe('Split group');
    expect(TRANSACTION_CSV_HEADERS['pt-BR'].slice(-7)[0]).toBe('Grupo');
  });

  it('SHOULD write the group code of a part AND leave it empty for an ordinary row', () => {
    expect(
      toCsvRow({ ...args, splitGroup: 'G2', transaction: make({}) }, 'BR', 'pt-BR').slice(-7)[0],
    ).toBe('G2');
    expect(toCsvRow({ ...args, transaction: make({}) }, 'BR', 'pt-BR').slice(-7)[0]).toBe('');
  });

  it('SHOULD write the negative adjustment with its sign (R$ 4,40 discount)', () => {
    expect(formatCsvAmount(-440, 'BR')).toBe('-4,40');
    expect(formatCsvAmount(-440, 'INTL')).toBe('-4.40');
    expect(formatCsvAmount(31240, 'BR')).toBe('312,40');
    expect(toCsvRow({ ...args, transaction: make({ value: -440 }) }, 'BR', 'pt-BR')[3]).toBe(
      '-4,40',
    );
  });
});

describe('trip column (spec 144 rule 22)', () => {
  const args = { belongsTo: 'Pessoal', categoryPath: 'X' };

  it('SHOULD put Trip / Viagem before the local-currency columns', () => {
    expect(TRANSACTION_CSV_HEADERS['en-US'].slice(-6)).toEqual([
      'Trip',
      'Original amount',
      'Original currency',
      'Rate',
      'Estimated',
      'IOF',
    ]);
    expect(TRANSACTION_CSV_HEADERS['pt-BR'].slice(-6)[0]).toBe('Viagem');
  });

  it('SHOULD write the trip name of a linked row AND leave it empty for the others', () => {
    const tripIndex = TRANSACTION_CSV_HEADERS['pt-BR'].indexOf('Viagem');

    expect(
      toCsvRow({ ...args, transaction: make({}), tripName: 'Lisbon' }, 'BR', 'pt-BR')[tripIndex],
    ).toBe('Lisbon');
    expect(toCsvRow({ ...args, transaction: make({}) }, 'BR', 'pt-BR')[tripIndex]).toBe('');
  });

  it('SHOULD write the original amount, currency, rate and estimated flag of a local-currency row (spec 145)', () => {
    const local = {
      fxRate: '6.123400',
      fxRateSource: 'AWESOMEAPI' as const,
      originalAmount: 3850,
      originalCurrency: 'EUR',
    };

    expect(
      toCsvRow(
        { ...args, transaction: make({ amountEstimated: true, local }) },
        'BR',
        'pt-BR',
      ).slice(-5, -1),
    ).toEqual(['38,50', 'EUR', '6,123400', 'Sim']);
    expect(
      toCsvRow(
        {
          ...args,
          transaction: make({
            amountEstimated: false,
            local: { ...local, originalAmount: 1500, originalCurrency: 'JPY' },
          }),
        },
        'INTL',
        'en-US',
      ).slice(-5, -1),
    ).toEqual(['1500', 'JPY', '6.123400', 'No']);
    expect(toCsvRow({ ...args, transaction: make({}) }, 'INTL', 'en-US').slice(-5, -1)).toEqual([
      '',
      '',
      '',
      '',
    ]);
  });
});
