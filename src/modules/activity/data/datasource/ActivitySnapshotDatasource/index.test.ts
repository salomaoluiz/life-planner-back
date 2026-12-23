import { ActivityEntityType, ActivityModule } from '@activity/domain/enum';
import { Database } from '@shared/infra/db/Database';

import { ActivitySnapshotDatasource } from './index';

const date = new Date('2022-04-15T00:00:00.000Z');
const owner = { owner: 'FAMILY', owner_id: 'f-1' };
const asset = { currency: 'BRL', name: 'Petrobras', ticker: 'PETR4', ...owner };
const account = { name: 'Conta corrente', ...owner };
function build(rows: Record<string, unknown>) {
  const client = {
    family: find({ name: 'Família Silva' }),
    investmentFixedIncomeAdjustment: find({ asset_id: 'asset-2' }),
    investmentFixedIncomeRate: find({ asset_id: 'asset-1' }),
    user: find({ name: 'Ana' }),
    ...Object.fromEntries(Object.entries(rows).map(([model, row]) => [model, find(row)])),
  };

  return new ActivitySnapshotDatasource({ client } as unknown as Database);
}
function find(row: unknown) {
  return {
    findFirst: jest.fn().mockResolvedValue(row),
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn().mockResolvedValue(row),
  };
}

const cases: [ActivityEntityType, string, unknown][] = [
  [
    ActivityEntityType.TRANSACTION,
    'financialTransaction',
    {
      account: { name: 'Conta corrente' },
      category: { name: 'Mercado' },
      credit_card: null,
      currency: 'BRL',
      date,
      description: 'Mercado',
      id: 'e-1',
      tags: [{ tag: { name: 'b' } }, { tag: { name: 'a' } }],
      type: 'EXPENSE',
      value: 120000,
      ...owner,
    },
  ],
  [
    ActivityEntityType.TRANSFER,
    'financialTransfer',
    {
      amount_out: 5000,
      currency_out: 'BRL',
      date_in: date,
      date_out: date,
      description: 'Poupar',
      from_account: account,
      id: 'e-1',
      to_account: { name: 'Poupança', owner: 'FAMILY', owner_id: 'f-2' },
    },
  ],
  [
    ActivityEntityType.SPLIT,
    'financialSplit',
    {
      account: { name: 'Conta' },
      credit_card: null,
      currency: 'BRL',
      date,
      description: 'Racha',
      id: 'e-1',
      transactions: [{ description: 'a', type: 'EXPENSE', value: 100 }],
      ...owner,
    },
  ],
  [
    ActivityEntityType.RECURRENCE,
    'financialRecurrence',
    {
      account: { name: 'Conta' },
      category: { name: 'Casa' },
      credit_card: null,
      currency: 'BRL',
      description: 'Aluguel',
      id: 'e-1',
      skipped_numbers: [],
      start_date: date,
      to_account: null,
      type: 'EXPENSE',
      value: 100,
      ...owner,
    },
  ],
  [
    ActivityEntityType.INSTALLMENT_PLAN,
    'financialInstallmentPlan',
    {
      category: { name: 'Casa' },
      credit_card: { title: 'Cartão Roxo' },
      currency: 'BRL',
      date,
      description: 'Sofá',
      id: 'e-1',
      installment_count: 6,
      total_value: 6000,
      ...owner,
    },
  ],
  [
    ActivityEntityType.INSTALLMENT_PREPAYMENT,
    'financialInstallmentPrepayment',
    {
      date,
      discount_transaction: null,
      id: 'e-1',
      installment_plan: {
        credit_card: { title: 'Cartão Roxo' },
        currency: 'BRL',
        description: 'Sofá',
      },
      target_invoice_month: '2026-12',
      ...owner,
    },
  ],
  [
    ActivityEntityType.INVOICE_PAYMENT,
    'financialInvoicePayment',
    {
      account: { name: 'Conta' },
      amount: 900,
      credit_card: { currency: 'BRL', title: 'Cartão Roxo' },
      id: 'e-1',
      invoice_month: '2026-11',
      method: 'ACCOUNT',
      paid_on: date,
      ...owner,
    },
  ],
  [
    ActivityEntityType.ACCOUNT,
    'financialAccount',
    {
      currency: 'BRL',
      favorites: [],
      icon: 'bank',
      id: 'e-1',
      initial_balance: 0,
      name: 'Conta',
      status: 'ACTIVE',
      type: 'CHECKING',
      ...owner,
    },
  ],
  [
    ActivityEntityType.CREDIT_CARD,
    'financialCreditCard',
    {
      brand: 'VISA',
      closing_day: 1,
      color: 'red',
      currency: 'BRL',
      due_day: 8,
      id: 'e-1',
      last_digits: null,
      limit: 100,
      payment_account: null,
      status: 'ACTIVE',
      title: 'Cartão Roxo',
      ...owner,
    },
  ],
  [
    ActivityEntityType.CATEGORY,
    'financialCategory',
    {
      exclude_from_totals: false,
      icon: 'cart',
      icon_color: 'red',
      id: 'e-1',
      name: 'Mercado',
      parent: null,
      status: 'ACTIVE',
      type: 'EXPENSE',
      ...owner,
    },
  ],
  [
    ActivityEntityType.TAG,
    'financialTag',
    { all_scopes: false, id: 'e-1', name: 'Viagem', ...owner },
  ],
  [
    ActivityEntityType.STOCK_PURCHASE_POSTING,
    'stockPurchase',
    {
      currency: 'BRL',
      id: 'e-1',
      market: { name: 'Mercado Exemplo' },
      purchase_date: date,
      receipt_total_cents: 5000,
      ...owner,
    },
  ],
  [
    ActivityEntityType.ASSET,
    'investmentAsset',
    { asset_class: 'STOCK', id: 'e-1', status: 'ACTIVE', ...asset },
  ],
  [
    ActivityEntityType.OPERATION,
    'investmentOperation',
    {
      account: { name: 'Conta' },
      asset,
      date,
      fees_total: 0,
      generate_transaction: true,
      id: 'e-1',
      quantity: { toString: () => '10' },
      total: 3000,
      transaction_id: 't-1',
      type: 'BUY',
      unit_price: { toString: () => '30' },
    },
  ],
  [
    ActivityEntityType.VALUATION,
    'investmentValuation',
    { asset, date, id: 'e-1', unit_price: { toString: () => '12.5' } },
  ],
  [
    ActivityEntityType.FIXED_INCOME_TERMS,
    'investmentFixedIncomeTerms',
    {
      asset,
      asset_id: 'e-1',
      liquidity: 'DAILY',
      liquidity_date: null,
      maturity_date: date,
      product: 'CDB',
      tax_exempt: false,
    },
  ],
  [
    ActivityEntityType.INCOME,
    'investmentIncome',
    {
      asset,
      currency: 'BRL',
      ex_date: null,
      id: 'e-1',
      net_amount: 800,
      notes: null,
      payment_date: date,
      quantity: null,
      received: false,
      transaction_id: null,
      type: 'DIVIDEND',
    },
  ],
  [
    ActivityEntityType.INCOME_SERIES,
    'investmentIncomeSeries',
    {
      amount_per_unit: { toString: () => '0.1' },
      asset,
      currency: 'BRL',
      end_date: null,
      first_payment_date: date,
      frequency_interval: 1,
      frequency_unit: 'MONTH',
      id: 'e-1',
      notes: null,
      type: 'DIVIDEND',
      with_finance: true,
    },
  ],
  [
    ActivityEntityType.CONVERSION,
    'investmentConversion',
    {
      cash_amount: null,
      date,
      from: asset,
      id: 'e-1',
      ratio_from: { toString: () => '1' },
      ratio_to: { toString: () => '2' },
      to: { ...asset, name: 'Outra', owner_id: 'f-2', ticker: null },
    },
  ],
];

describe('composite ids and special readers', () => {
  it('SHOULD find an invoice payment by card and month, AND a prepayment by plan', async () => {
    const payment = build({
      financialInvoicePayment: {
        account: { name: 'Conta' },
        amount: 900,
        credit_card: { currency: 'BRL', title: 'Cartão Roxo' },
        id: 'p-1',
        invoice_month: '2026-11',
        method: 'ACCOUNT',
        paid_on: date,
        ...owner,
      },
    });
    const prepayment = build({
      financialInstallmentPrepayment: {
        date,
        discount_transaction: null,
        id: 'pp-1',
        installment_plan: {
          credit_card: { title: 'Cartão Roxo' },
          currency: 'BRL',
          description: 'Sofá',
        },
        target_invoice_month: '2026-12',
        ...owner,
      },
    });

    await expect(
      payment.read(ActivityEntityType.INVOICE_PAYMENT, 'card-1:2026-11'),
    ).resolves.toMatchObject({
      entityId: 'p-1',
    });
    await expect(
      prepayment.read(ActivityEntityType.INSTALLMENT_PREPAYMENT, 'plan:plan-1'),
    ).resolves.toMatchObject({
      entityId: 'pp-1',
    });
  });

  it('SHOULD describe a balance adjustment by the account AND a CSV import by its owner', async () => {
    const adjust = build({
      financialAccount: {
        currency: 'BRL',
        id: 'a-1',
        ledger_balance: 1500,
        name: 'Conta',
        ...owner,
      },
    });

    await expect(adjust.read(ActivityEntityType.BALANCE_ADJUSTMENT, 'a-1')).resolves.toMatchObject({
      amountCents: 1500,
      label: 'Conta',
    });
    await expect(
      build({}).read(ActivityEntityType.TRANSACTION_IMPORT, 'FAMILY|f-1'),
    ).resolves.toMatchObject({
      entityId: '',
      owners: [expect.objectContaining({ ownerId: 'f-1', ownerName: 'Família Silva' })],
    });
  });
});

describe('fixed income and valuation keys', () => {
  const terms = {
    asset,
    asset_id: 'asset-1',
    liquidity: 'DAILY',
    liquidity_date: null,
    maturity_date: date,
    product: 'CDB',
    tax_exempt: false,
  };

  it('SHOULD find the title of a rate AND of an adjustment by their ids', async () => {
    const reader = build({ investmentFixedIncomeTerms: terms });

    await expect(
      reader.read(ActivityEntityType.FIXED_INCOME_TERMS, 'rate:r-1'),
    ).resolves.toMatchObject({
      entityId: 'asset-1',
    });
    await expect(
      reader.read(ActivityEntityType.FIXED_INCOME_TERMS, 'adjustment:a-1'),
    ).resolves.toMatchObject({
      entityId: 'asset-1',
    });
  });

  it('SHOULD find a valuation by asset and date AND an income with its series', async () => {
    const valuation = build({
      investmentValuation: { asset, date, id: 'v-1', unit_price: { toString: () => '12.5' } },
    });
    const income = build({
      investmentIncome: {
        asset,
        asset_id: 'asset-1',
        currency: 'BRL',
        id: 'i-1',
        net_amount: 800,
        payment_date: date,
        series_id: 's-1',
        type: 'DIVIDEND',
      },
    });

    await expect(
      valuation.read(ActivityEntityType.VALUATION, 'asset-1:2026-10-01'),
    ).resolves.toMatchObject({
      entityId: 'v-1',
    });
    await expect(income.read(ActivityEntityType.INCOME, 'i-1')).resolves.toMatchObject({
      extra: { assetId: 'asset-1' },
      refs: { seriesId: 's-1' },
    });
  });
});

describe('ActivitySnapshotDatasource', () => {
  it.each(cases)('SHOULD read a %s snapshot with its owner AND label', async (type, model, row) => {
    const snapshot = await build({ [model]: row }).read(type, 'e-1');

    expect(snapshot).toMatchObject({ entityType: type });
    expect(snapshot?.label).toEqual(expect.any(String));
    expect(snapshot?.owners.length).toBeGreaterThan(0);
    expect(snapshot?.owners[0].ownerName).toBe('Família Silva');
  });

  it.each(cases)('SHOULD return null for a %s that is gone', async (type, model) => {
    await expect(build({ [model]: null }).read(type, 'e-1')).resolves.toBeNull();
  });

  it('SHOULD sign an expense negative AND resolve the tag names sorted', async () => {
    const snapshot = await build({ financialTransaction: cases[0][2] }).read(
      ActivityEntityType.TRANSACTION,
      'e-1',
    );

    expect(snapshot).toMatchObject({
      amountCents: -120000,
      bookingDate: '2022-04-15',
      fields: { category: 'Mercado', tags: ['a', 'b'] },
      modules: [ActivityModule.FINANCE],
      sources: ['Conta corrente'],
    });
  });

  it('SHOULD list both owners WHEN a transfer or a conversion crosses owners', async () => {
    const transfer = await build({ financialTransfer: cases[1][2] }).read(
      ActivityEntityType.TRANSFER,
      'e-1',
    );
    const conversion = await build({ investmentConversion: cases[18][2] }).read(
      ActivityEntityType.CONVERSION,
      'e-1',
    );

    expect(transfer?.owners.map((entry) => entry.ownerId)).toEqual(['f-1', 'f-2']);
    expect(conversion?.owners.map((entry) => entry.ownerId)).toEqual(['f-1', 'f-2']);
  });

  it('SHOULD put an operation with a finance row in both modules', async () => {
    const snapshot = await build({ investmentOperation: cases[13][2] }).read(
      ActivityEntityType.OPERATION,
      'e-1',
    );

    expect(snapshot?.modules).toEqual([ActivityModule.INVESTMENT, ActivityModule.FINANCE]);
    expect(snapshot?.amountCents).toBe(-3000);
  });

  it('SHOULD skip a system category (no owner) AND throw for an entity without a reader', async () => {
    const system = { ...(cases[9][2] as object), owner: null, owner_id: null };

    await expect(
      build({ financialCategory: system }).read(ActivityEntityType.CATEGORY, 'e-1'),
    ).resolves.toBeNull();
    await expect(build({}).read(ActivityEntityType.CORPORATE_EVENT, 'x')).rejects.toThrow(
      'No activity snapshot reader',
    );
  });

  it('SHOULD name a USER owner with the user name', async () => {
    const row = { ...(cases[11][2] as object), owner: 'USER', owner_id: 'u-1' };
    const snapshot = await build({ financialTag: row }).read(ActivityEntityType.TAG, 'e-1');

    expect(snapshot?.owners[0].ownerName).toBe('Ana');
  });
});

describe('inbox and API token snapshots (spec 165)', () => {
  const inboxRow = {
    account_id: null,
    amount: 1234,
    category_id: null,
    created_at: new Date('2026-12-16T15:02:11.000Z'),
    created_by: null,
    credit_card_id: 'card-1',
    currency: 'BRL',
    date: new Date('2026-12-16T00:00:00.000Z'),
    dedup_key: null,
    description: 'Bakery',
    discarded_amount: null,
    discarded_at: null,
    discarded_by: null,
    id: 'inbox-1',
    kind: 'EXPENSE',
    missing_fx_count: 0,
    month: null,
    owner: 'USER',
    owner_id: 'u-1',
    recorded_at: null,
    recorded_by: null,
    source: 'API',
    source_text: 'Blue card',
    status: 'OPEN',
    token: { name: 'iPhone Wallet' },
    token_id: 'token-1',
    transaction_id: null,
    updated_at: new Date('2026-12-16T15:02:11.000Z'),
  };

  it('SHOULD read an inbox item with its status, source and token name', async () => {
    const snapshot = await build({ financeInboxItem: inboxRow }).read(
      ActivityEntityType.INBOX_ITEM,
      'inbox-1',
    );

    expect(snapshot).toMatchObject({
      amountCents: -1234,
      bookingDate: '2026-12-16',
      currency: 'BRL',
      entityId: 'inbox-1',
      entityType: ActivityEntityType.INBOX_ITEM,
      fields: {
        amountCents: -1234,
        currency: 'BRL',
        date: '2026-12-16',
        description: 'Bakery',
        kind: 'EXPENSE',
        source: 'API',
        status: 'OPEN',
        tokenName: 'iPhone Wallet',
      },
      label: 'Bakery',
      modules: [ActivityModule.FINANCE],
      owners: [expect.objectContaining({ ownerId: 'u-1', ownerName: 'Ana' })],
      sources: ['iPhone Wallet'],
    });
    await expect(
      build({ financeInboxItem: null }).read(ActivityEntityType.INBOX_ITEM, 'inbox-1'),
    ).resolves.toBeNull();
  });

  it('SHOULD read an API token metadata AND NEVER copy its hash', async () => {
    const tokenRow = {
      created_at: new Date('2026-12-16T15:02:11.000Z'),
      expires_at: new Date('2027-03-16T15:02:11.000Z'),
      id: 'token-1',
      last_used_at: null,
      name: 'iPhone Wallet',
      owner: 'USER',
      owner_id: 'u-1',
      prefix: 'abcd',
      revoked_at: null,
      scope: 'FINANCE_INBOX_CREATE',
      token_hash: 'secret-hash-never-in-the-snapshot',
      user_id: 'u-1',
    };

    const snapshot = await build({ apiToken: tokenRow }).read(
      ActivityEntityType.API_TOKEN,
      'token-1',
    );

    expect(snapshot).toMatchObject({
      entityId: 'token-1',
      entityType: ActivityEntityType.API_TOKEN,
      fields: {
        expiresAt: '2027-03-16T15:02:11.000Z',
        owner: 'u-1',
        prefix: 'abcd',
        revokedAt: null,
        scope: 'FINANCE_INBOX_CREATE',
      },
      label: 'iPhone Wallet',
      modules: [ActivityModule.FINANCE],
      owners: [expect.objectContaining({ ownerId: 'u-1', ownerName: 'Ana' })],
    });
    expect(JSON.stringify(snapshot)).not.toContain('secret-hash');
    expect(JSON.stringify(snapshot)).not.toContain('token_hash');
    expect(JSON.stringify(snapshot)).not.toContain('user_id');
    await expect(
      build({ apiToken: null }).read(ActivityEntityType.API_TOKEN, 'token-1'),
    ).resolves.toBeNull();
  });
});

describe('allocation snapshots (spec 139)', () => {
  function reader(targets: unknown[], settings: unknown) {
    const client = {
      family: find({ name: 'Família Silva' }),
      investmentAllocationTarget: { findMany: jest.fn().mockResolvedValue(targets) },
      investmentContributionSettings: { findFirst: jest.fn().mockResolvedValue(settings) },
      user: find({ name: 'Ana' }),
    };

    return new ActivitySnapshotDatasource({ client } as unknown as Database);
  }

  it('SHOULD read the targets of an owner as class → basis points', async () => {
    const snapshot = await reader(
      [
        { asset_class: 'BR_REIT', max_asset_in_class_bp: 2500, target_bp: 3000, ...owner },
        { asset_class: 'BR_STOCK', max_asset_in_class_bp: null, target_bp: 7000, ...owner },
      ],
      null,
    ).read(ActivityEntityType.ALLOCATION_TARGETS, 'f-1');

    expect(snapshot).toMatchObject({
      entityId: 'f-1',
      fields: {
        BR_REIT: 3000,
        BR_REITMaxAssetInClassBp: 2500,
        BR_STOCK: 7000,
        BR_STOCKMaxAssetInClassBp: null,
      },
      modules: [ActivityModule.INVESTMENT],
    });
    expect(snapshot?.owners[0]?.ownerName).toBe('Família Silva');
  });

  it('SHOULD read the settings of an owner AND nothing without rows', async () => {
    const snapshot = await reader([], {
      max_asset_portfolio_bp: 1000,
      max_assets: 3,
      min_block_cents: BigInt(70_000),
      ...owner,
    }).read(ActivityEntityType.ALLOCATION_SETTINGS, 'f-1');

    expect(snapshot).toMatchObject({
      fields: { maxAssetPortfolioBp: 1000, maxAssets: 3, minBlockCents: 70_000 },
    });
    await expect(
      reader([], null).read(ActivityEntityType.ALLOCATION_TARGETS, 'f-1'),
    ).resolves.toBeNull();
    await expect(
      reader([], null).read(ActivityEntityType.ALLOCATION_SETTINGS, 'f-1'),
    ).resolves.toBeNull();
  });
});

describe('review snapshots (spec 141)', () => {
  function reader(review: unknown, settings: unknown) {
    const client = {
      family: find({ name: 'Família Silva' }),
      investmentAssetReview: { findUnique: jest.fn().mockResolvedValue(review) },
      investmentReviewSettings: { findFirst: jest.fn().mockResolvedValue(settings) },
      user: find({ name: 'Ana' }),
    };

    return new ActivitySnapshotDatasource({ client } as unknown as Database);
  }

  it('SHOULD read a review by its id, named by the ticker of the asset', async () => {
    const snapshot = await reader(
      {
        asset: { name: 'Itausa', ticker: 'ITSA4', ...owner },
        asset_id: 'a-1',
        id: 'r-1',
        note: 'ok',
        reviewed_on: new Date('2026-12-03T00:00:00Z'),
        score: 80,
      },
      null,
    ).read(ActivityEntityType.INVESTMENT_REVIEW, 'r-1');

    expect(snapshot).toMatchObject({
      bookingDate: '2026-12-03',
      entityId: 'r-1',
      extra: { assetId: 'a-1' },
      fields: { hasNote: true, score: 80 },
      label: 'ITSA4',
      modules: [ActivityModule.INVESTMENT],
    });
  });

  it('SHOULD read the settings of an owner AND nothing without rows', async () => {
    const snapshot = await reader(null, {
      enabled: true,
      window_months: 6,
      ...owner,
    }).read(ActivityEntityType.INVESTMENT_REVIEW_SETTINGS, 'f-1');

    expect(snapshot).toMatchObject({ entityId: 'f-1', fields: { enabled: true, windowMonths: 6 } });
    await expect(
      reader(null, null).read(ActivityEntityType.INVESTMENT_REVIEW, 'r-1'),
    ).resolves.toBeNull();
    await expect(
      reader(null, null).read(ActivityEntityType.INVESTMENT_REVIEW_SETTINGS, 'f-1'),
    ).resolves.toBeNull();
  });
});

describe('matrix snapshots (spec 142)', () => {
  function reader(group: unknown, asset: unknown) {
    const client = {
      family: find({ name: 'Família Silva' }),
      investmentAnalysisGroup: { findUnique: jest.fn().mockResolvedValue(group) },
      investmentAsset: { findUnique: jest.fn().mockResolvedValue(asset) },
      user: find({ name: 'Ana' }),
    };

    return new ActivitySnapshotDatasource({ client } as unknown as Database);
  }

  it('SHOULD read a group with counts only AND nothing for a missing row', async () => {
    const snapshot = await reader(
      {
        archived_at: null,
        classes: [{ asset_class: 'BR_STOCK' }, { asset_class: 'BR_REIT' }],
        id: 'g-1',
        kind: 'WEIGHTED',
        name: 'Qualitative',
        owner: 'FAMILY',
        owner_id: 'f-1',
        questions: [{}, {}],
        weight: 2,
      },
      null,
    ).read(ActivityEntityType.INVESTMENT_ANALYSIS_GROUP, 'g-1');

    expect(snapshot).toMatchObject({
      fields: { archived: false, classes: ['BR_REIT', 'BR_STOCK'], questions: 2, weight: 2 },
      label: 'Qualitative',
      modules: [ActivityModule.INVESTMENT],
    });
    await expect(
      reader(null, null).read(ActivityEntityType.INVESTMENT_ANALYSIS_GROUP, 'g-1'),
    ).resolves.toBeNull();
  });

  it('SHOULD read the groups of an asset AND nothing for a missing asset', async () => {
    const snapshot = await reader(null, {
      analysis_groups: [{}, {}, {}],
      id: 'a-1',
      name: 'Itausa',
      owner: 'FAMILY',
      owner_id: 'f-1',
      ticker: null,
    }).read(ActivityEntityType.INVESTMENT_ASSET_ANALYSIS_GROUPS, 'a-1');

    expect(snapshot).toMatchObject({
      extra: { assetId: 'a-1' },
      fields: { groups: 3 },
      label: 'Itausa',
    });
    await expect(
      reader(null, null).read(ActivityEntityType.INVESTMENT_ASSET_ANALYSIS_GROUPS, 'a-1'),
    ).resolves.toBeNull();
  });
});

describe('financing snapshot (spec 167)', () => {
  const financingRow = {
    account: { name: 'Checking' },
    amortization_mode: 'REDUCE_TERM',
    archived_at: null,
    category: { name: 'Financing' },
    color: '#336699',
    currency: 'BRL',
    events: [],
    fees: [{ amount: 6230 }, { amount: 2500 }],
    icon: 'home',
    id: 'financing-1',
    installment_amount: null,
    installments: 119,
    name: 'Apartment',
    notes: null,
    owner: 'USER',
    owner_id: 'u-1',
    payment_day: 10,
    principal: BigInt(17850000),
    rate_unit: 'YEAR',
    rate_value: '10.5000',
    start_month: new Date('2027-01-01T00:00:00.000Z'),
    term_kind: 'SAC',
  };

  it('SHOULD read the inputs of a financing, with its fees summed and no schedule', async () => {
    const snapshot = await build({ financialFinancing: financingRow }).read(
      ActivityEntityType.FINANCING,
      'financing-1',
    );

    expect(snapshot).toMatchObject({
      entityId: 'financing-1',
      entityType: ActivityEntityType.FINANCING,
      fields: {
        account: 'Checking',
        archived: false,
        fees: 8730,
        principal: 17850000,
        rateValue: 10.5,
        startMonth: '2027-01',
      },
      label: 'Apartment',
      modules: [ActivityModule.FINANCE],
      sources: ['Checking'],
    });
    await expect(
      build({ financialFinancing: null }).read(ActivityEntityType.FINANCING, 'financing-1'),
    ).resolves.toBeNull();
  });

  it('SHOULD record the term kind in force: the latest payment or term change (spec 171)', async () => {
    const fixed = await build({
      financialFinancing: {
        ...financingRow,
        events: [
          { installment_amount: BigInt(350000), installments: null, kind: 'PAYMENT_CHANGE' },
        ],
      },
    }).read(ActivityEntityType.FINANCING, 'financing-1');
    const sac = await build({
      financialFinancing: {
        ...financingRow,
        events: [{ installment_amount: null, installments: 60, kind: 'TERM_CHANGE' }],
        installment_amount: BigInt(300000),
        term_kind: 'FIXED_INSTALLMENT',
      },
    }).read(ActivityEntityType.FINANCING, 'financing-1');

    expect(fixed?.fields).toMatchObject({
      installmentAmount: 350000,
      termKind: 'FIXED_INSTALLMENT',
    });
    expect(sac?.fields).toMatchObject({
      installmentAmount: null,
      installments: 60,
      termKind: 'SAC',
    });
  });
});

describe('goal snapshot (spec 168)', () => {
  const goalRow = {
    archived_at: null,
    color: '#336699',
    currency: 'BRL',
    deadline_month: new Date('2027-06-01T00:00:00.000Z'),
    icon: 'printer',
    id: 'goal-1',
    item_day: 1,
    name: 'Printer',
    notes: null,
    origin_account: { name: 'Checking' },
    owner: 'USER',
    owner_id: 'u-1',
    sources: [
      { account: null, asset: { name: 'Stock' }, position: 1 },
      { account: { name: 'Savings' }, asset: null, position: 0 },
    ],
    target: BigInt(300000),
  };

  it('SHOULD read the inputs of a goal with its sources in order and no computed value', async () => {
    const snapshot = await build({ financeGoal: goalRow }).read(ActivityEntityType.GOAL, 'goal-1');

    expect(snapshot).toMatchObject({
      entityId: 'goal-1',
      entityType: ActivityEntityType.GOAL,
      fields: {
        archived: false,
        deadlineMonth: '2027-06',
        origin: 'Checking',
        sources: 'Savings, Stock',
        target: 300000,
      },
      label: 'Printer',
      modules: [ActivityModule.FINANCE],
      sources: ['Savings', 'Stock'],
    });
    await expect(
      build({ financeGoal: null }).read(ActivityEntityType.GOAL, 'goal-1'),
    ).resolves.toBeNull();
  });
});
