import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';

import { composeEvent, composeSummary, composeUrgent, testPushTitle } from './index';

function item(
  overrides: { description?: string } & Partial<NotificationItemInput> = {},
): NotificationItemInput {
  const { description = 'Iogurte natural', ...rest } = overrides;

  return {
    dueDate: '2026-11-23',
    module: 'STOCK',
    owner: 'FAMILY' as never,
    ownerId: 'family-1',
    route: '/stock/items/item-1',
    snapshot: { description, location: 'Geladeira', ownerName: 'Casa Exemplo', valueCents: 21430 },
    sourceId: `lot-${description}`,
    state: 'DUE_TODAY',
    type: 'STOCK_EXPIRING',
    ...rest,
  };
}

describe('composeSummary', () => {
  it('SHOULD return null WHEN there is nothing to tell (nothing is created or sent)', () => {
    expect(composeSummary([], 'pt-BR')).toBeNull();
  });

  it('SHOULD order DUE_TODAY, OVERDUE, UPCOMING (by date, type, description) AND number the positions', () => {
    const notice = composeSummary(
      [
        item({ description: 'B', dueDate: '2026-11-25', state: 'UPCOMING' }),
        item({
          description: 'Z',
          dueDate: '2026-11-24',
          state: 'UPCOMING',
          type: 'FINANCE_BILL_DUE',
        }),
        item({ description: 'A', dueDate: '2026-11-24', state: 'UPCOMING' }),
        item({ description: 'Old', dueDate: '2026-11-10', state: 'OVERDUE' }),
        item({ description: 'Today', state: 'DUE_TODAY' }),
      ],
      'pt-BR',
    );

    expect(notice?.items.map((entry) => entry.snapshot.description)).toEqual([
      'Today',
      'Old',
      'A',
      'Z',
      'B',
    ]);
    expect(notice?.items.map((entry) => entry.position)).toEqual([0, 1, 2, 3, 4]);
    expect(notice?.items[0].dedupeKey).toBe('STOCK_EXPIRING:lot-Today:2026-11-23');
  });

  it('SHOULD title "Hoje: X vencem, Y nos próximos dias" WHEN urgent AND other items exist', () => {
    const notice = composeSummary(
      [
        item(),
        item({ description: 'Pão', state: 'UPCOMING' }),
        item({ description: 'Leite', state: 'UPCOMING' }),
      ],
      'pt-BR',
    );

    expect(notice?.title).toBe('Hoje: 1 vencem, 2 nos próximos dias');
  });

  it('SHOULD title "Today: N notices" in English WHEN nothing is urgent (only overdue, 13.7)', () => {
    const notice = composeSummary(
      [item({ state: 'OVERDUE' }), item({ description: 'Pão', state: 'OVERDUE' })],
      'en-US',
    );

    expect(notice?.title).toBe('Today: 2 notices');
  });

  it('SHOULD list the first 3 descriptions cut at 40 characters AND "+N" for the rest, WITHOUT amounts', () => {
    const long = 'A'.repeat(60);
    const notice = composeSummary(
      ['B', 'C', 'D', 'E']
        .map((description) => item({ description }))
        .concat(item({ description: long })),
      'pt-BR',
    );

    expect(notice?.body).toBe(`${'A'.repeat(39)}…, B, C +2`);
    expect(notice?.body).not.toContain('21430');
  });
});

describe('composeSummary with FINANCE_INBOX (spec 165 FR 36)', () => {
  function inboxItem(overrides: Partial<NotificationItemInput> = {}): NotificationItemInput {
    return item({
      module: 'FINANCE',
      route: '/financial/inbox',
      snapshot: { count: 2, description: 'To record' },
      sourceId: 'USER:user-1',
      type: 'FINANCE_INBOX',
      ...overrides,
    });
  }

  it('SHOULD add ONE localized line summing the open items of every owner', () => {
    const items = [
      inboxItem({ sourceId: 'USER:user-1' }),
      inboxItem({
        owner: 'FAMILY' as never,
        ownerId: 'family-1',
        snapshot: { count: 1, description: 'Casa' },
        sourceId: 'FAMILY:family-1',
      }),
    ];

    expect(composeSummary(items, 'pt-BR')?.body).toBe('3 itens para lançar');
    expect(composeSummary(items, 'en-US')?.body).toBe('3 items to record');
  });

  it('SHOULD name the reinvestment on the last day of the month WHEN the item carries it', () => {
    const lastDay = inboxItem({
      dueDate: '2026-12-31',
      snapshot: {
        count: 1,
        description: 'To record',
        reinvestmentCents: 30000,
        reinvestmentMonth: '2026-12',
      },
    });

    expect(composeSummary([lastDay], 'pt-BR')?.body).toBe('Reinvestimento de dez: R$ 300');
    expect(composeSummary([lastDay], 'en-US')?.body).toBe('Reinvestment Dec: R$ 300');
  });

  it('SHOULD keep the other lines next to the single inbox line', () => {
    const notice = composeSummary(
      [
        inboxItem(),
        item({ description: 'Conta de luz', module: 'FINANCE', type: 'FINANCE_BILL_DUE' }),
      ],
      'pt-BR',
    );

    expect(notice?.body).toBe('Conta de luz, 2 itens para lançar');
  });
});

describe('composeUrgent', () => {
  it('SHOULD write the stock title with the location and owner in the body', () => {
    const notice = composeUrgent(item({ description: 'Creme de leite' }), 'pt-BR');

    expect(notice.title).toBe('Vence hoje: Creme de leite');
    expect(notice.body).toBe('Geladeira · Casa Exemplo');
    expect(notice.items).toHaveLength(1);
  });

  it('SHOULD write the bill and invoice titles in both languages with the account or card name', () => {
    const bill = item({
      module: 'FINANCE',
      snapshot: { accountName: 'Conta corrente', description: 'Luz', valueCents: 100 },
      type: 'FINANCE_BILL_DUE',
    });
    const invoice = item({
      module: 'FINANCE',
      snapshot: { cardName: 'Cartão Roxo', description: 'Cartão Roxo' },
      type: 'FINANCE_INVOICE_DUE',
    });

    expect(composeUrgent(bill, 'pt-BR')).toEqual(
      expect.objectContaining({ body: 'Conta corrente', title: 'Conta vence hoje: Luz' }),
    );
    expect(composeUrgent(bill, 'en-US').title).toBe('Bill due today: Luz');
    expect(composeUrgent(invoice, 'pt-BR').title).toBe('Fatura vence hoje: Cartão Roxo');
    expect(composeUrgent(invoice, 'en-US').title).toBe('Invoice due today: Cartão Roxo');
    expect(composeUrgent(item(), 'en-US').title).toBe('Expires today: Iogurte natural');
  });
});

it('SHOULD give the test push title per locale', () => {
  expect(testPushTitle('pt-BR')).toBe('Notificações funcionando');
  expect(testPushTitle('en-US')).toBe('Notifications are working');
});

describe('composeUrgent for MARKET_DATA_SOURCE (spec 132 FR 21)', () => {
  function market(snapshot: Partial<NotificationItemInput['snapshot']>): NotificationItemInput {
    return item({
      module: 'INVESTMENT',
      route: '/investments/data-sources',
      snapshot: { description: 'BRAPI_RESERVED', ...snapshot },
      sourceId: 'BRAPI_RESERVED:2026-11',
      type: 'MARKET_DATA_SOURCE',
    });
  }

  it('SHOULD tell the quota percent AND the renewal day in pt-BR and en-US', () => {
    const snapshot = { percent: 85, reason: 'BRAPI_RESERVED' as const, resetsOn: '2026-12-01' };

    expect(composeUrgent(market(snapshot), 'pt-BR')).toMatchObject({
      body: 'As cotações automáticas passaram para as fontes gratuitas até 01/12.',
      title: 'Brapi em 85% da cota',
    });
    expect(composeUrgent(market(snapshot), 'en-US')).toMatchObject({
      body: 'Automatic quotes moved to free sources until 12/01.',
      title: 'brapi at 85% of its quota',
    });
  });

  it('SHOULD tell the exhausted quota AND the missing close quotes', () => {
    expect(
      composeUrgent(market({ reason: 'BRAPI_EXHAUSTED', resetsOn: '2026-12-01' }), 'pt-BR').title,
    ).toBe('Cota da Brapi esgotada');
    expect(composeUrgent(market({ count: 3, reason: 'CLOSE_MISSING' }), 'pt-BR')).toMatchObject({
      body: 'Nenhuma fonte respondeu para 3 ativos. Eles vão primeiro no próximo horário.',
      title: 'Cotações de fechamento não atualizadas',
    });
    expect(composeUrgent(market({ count: 3, reason: 'CLOSE_MISSING' }), 'en-US').title).toBe(
      'Closing quotes not updated',
    );
  });

  it('SHOULD keep the key per reason AND day so a reason pushes once a day', () => {
    expect(composeUrgent(market({ reason: 'BRAPI_RESERVED' }), 'pt-BR').items[0].dedupeKey).toBe(
      'MARKET_DATA_SOURCE:BRAPI_RESERVED:2026-11:2026-11-23',
    );
  });
});

describe('routine swap notices (spec 177)', () => {
  const swap = item({
    module: 'ROUTINE',
    route: '/routines/today?date=2026-11-23&request=r1',
    sourceId: 'r1:REQUEST',
    type: 'ROUTINE_SWAP',
  });
  const swapItem = {
    ...swap,
    snapshot: {
      actorName: 'Marina',
      description: 'Lixo',
      swapEvent: 'REQUEST' as const,
      swapKind: 'PASS' as const,
      taskName: 'Lixo',
      when: 'hoje 20:00',
    },
  };

  it('SHOULD compose an event notice from the swap catalog with one item AND no task text in a summary', () => {
    const notice = composeEvent(swapItem, 'pt-BR');

    expect(notice.title).toContain('Marina pede para você pegar uma tarefa');
    expect(notice.items).toHaveLength(1);
    expect(notice.items[0]).toMatchObject({
      dedupeKey: 'ROUTINE_SWAP:r1:REQUEST:2026-11-23',
      position: 0,
    });
  });

  it('SHOULD route composeUrgent of a ROUTINE_SWAP item to the same text', () => {
    expect(composeUrgent(swapItem, 'en-US')).toEqual(composeEvent(swapItem, 'en-US'));
  });
});
