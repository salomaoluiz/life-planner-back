import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';

import {
  composeEvent,
  composeReport,
  composeRoutineGroup,
  composeSummary,
  composeUrgent,
  testPushTitle,
} from './index';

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

describe('routine comment notices (spec 190)', () => {
  const comment = {
    ...item({ module: 'ROUTINE', sourceId: 'task-1', type: 'ROUTINE_COMMENT' }),
    snapshot: {
      actorName: 'Ana Souza',
      count: 1,
      description: 'Lixo',
      excerpt: 'acabou',
      mentioned: true,
      taskName: 'Lixo',
      when: 'hoje',
    },
  };

  it('SHOULD compose a comment event notice in the recipient locale AND route composeUrgent to it', () => {
    expect(composeEvent(comment, 'pt-BR').title).toBe('Ana mencionou você em Lixo: acabou');
    expect(composeEvent(comment, 'en-US').title).toBe('Ana mentioned you on Lixo: acabou');
    expect(composeUrgent(comment, 'en-US')).toEqual(composeEvent(comment, 'en-US'));
  });
});

function dayLine(event: 'DAY_OVERDUE' | 'DAY_TODAY', count: number, timed = 0) {
  return routineItem({
    snapshot: { count, routineEvent: event, timed },
    sourceId: event === 'DAY_TODAY' ? 'TODAY' : 'OVERDUE',
    state: event === 'DAY_TODAY' ? 'DUE_TODAY' : 'OVERDUE',
    type: 'ROUTINE_DAY',
  });
}
function routineItem(
  overrides: { snapshot?: Partial<NotificationItemInput['snapshot']> } & Omit<
    Partial<NotificationItemInput>,
    'snapshot'
  > = {},
): NotificationItemInput {
  const { snapshot, ...rest } = overrides;

  return {
    dueDate: '2026-12-24',
    module: 'ROUTINE',
    owner: 'FAMILY' as never,
    ownerId: 'family-1',
    route: '/routines/today',
    snapshot: {
      description: 'x',
      routineName: 'Casa',
      taskName: 'Tirar o lixo',
      timeOfDay: '20:00',
      whose: 'MINE',
      ...snapshot,
    },
    sourceId: 'task-1:20:00',
    state: 'DUE_TODAY',
    type: 'ROUTINE_REMINDER',
    ...rest,
  };
}

describe('routine notices (spec 180)', () => {
  it('SHOULD compose a group sorted by routine then task name, one item per occurrence with positions', () => {
    const notice = composeRoutineGroup(
      [
        routineItem({ snapshot: { routineName: 'Casa', taskName: 'Varrer' }, sourceId: 'c:20:00' }),
        routineItem({ snapshot: { routineName: 'Água', taskName: 'Z' }, sourceId: 'a:20:00' }),
        routineItem({ snapshot: { routineName: 'Casa', taskName: 'Álcool' }, sourceId: 'b:20:00' }),
      ],
      'pt-BR',
      'REMINDER',
    );

    expect(notice.title).toBe('3 tarefas agora');
    expect(notice.body).toBe('Z, Álcool e Varrer');
    expect(notice.items.map((entry) => entry.position)).toEqual([0, 1, 2]);
    expect(notice.items[0].dedupeKey).toBe('ROUTINE_REMINDER:a:20:00:2026-12-24');
  });

  it('SHOULD compose an overdue group as late text', () => {
    const notice = composeRoutineGroup([routineItem()], 'pt-BR', 'LATE');

    expect(notice.title).toBe('Tirar o lixo está atrasada');
  });

  it('SHOULD title the summary "Hoje: 1 vence, 5 tarefas de rotina" and write ONE routine body entry', () => {
    const notice = composeSummary(
      [item({ description: 'Iogurte' }), dayLine('DAY_TODAY', 5, 3), dayLine('DAY_OVERDUE', 1)],
      'pt-BR',
    );

    expect(notice?.title).toBe('Hoje: 1 vence, 5 tarefas de rotina');
    expect(notice?.body).toBe('Rotinas: 5 suas (3 com hora), 1 atrasada, Iogurte');
    expect(notice?.items).toHaveLength(3);
  });

  it('SHOULD title a summary with only routine lines and count the overdue line when there is no today line', () => {
    expect(composeSummary([dayLine('DAY_TODAY', 5, 3)], 'en-US')?.title).toBe(
      'Today: 5 routine tasks',
    );
    expect(composeSummary([dayLine('DAY_OVERDUE', 2)], 'pt-BR')?.title).toBe(
      'Hoje: 2 tarefas de rotina',
    );
  });

  it('SHOULD keep the summary of a user without routine lines unchanged', () => {
    expect(composeSummary([item()], 'pt-BR')?.title).toBe('Hoje: 1 avisos');
  });

  it('SHOULD write the turn alert for the person it goes to and an overdue single through composeUrgent', () => {
    const turn = routineItem({
      snapshot: {
        count: 3,
        memberId: 'pedro',
        memberName: 'Pedro',
        missedDates: ['2026-12-16', '2026-12-18', '2026-12-21'],
        mode: 'ROTATION',
        routineEvent: 'TURN',
      },
      type: 'ROUTINE_ALERT',
      userIds: ['ana'],
    });

    expect(composeUrgent(turn, 'pt-BR').title).toBe(
      'Pedro não fez Tirar o lixo nas últimas 3 vezes',
    );
    expect(composeUrgent({ ...turn, userIds: ['pedro'] }, 'pt-BR').title).toBe(
      'Você não fez Tirar o lixo nas últimas 3 vezes',
    );
    expect(
      composeUrgent(
        routineItem({ snapshot: { routineEvent: 'LATE' }, type: 'ROUTINE_ALERT' }),
        'pt-BR',
      ).title,
    ).toBe('Tirar o lixo está atrasada');
  });

  it('SHOULD refuse ROUTINE_DAY and ROUTINE_REMINDER as urgent notices', () => {
    expect(() => composeUrgent(routineItem({ type: 'ROUTINE_DAY' }), 'pt-BR')).toThrow();
    expect(() => composeUrgent(routineItem(), 'pt-BR')).toThrow();
  });
});

describe('routine report notices (spec 183)', () => {
  const report = item({
    module: 'ROUTINE',
    snapshot: {
      description: 'x',
      done: 3,
      mine: null,
      missed: 1,
      ownerName: 'Casa Exemplo',
      periodEnd: '2026-12-27',
      periodStart: '2026-12-21',
      reportKind: 'WEEK',
      reportRate: 75,
      routineEvent: 'REPORT',
    },
    sourceId: 'family-1:WEEK:2026-12-21',
    type: 'ROUTINE_REPORT',
  });

  it('SHOULD compose the report push with its dedupe key', () => {
    const composed = composeReport(report, 'pt-BR');

    expect(composed.title).toBe('Rotinas: semana de 21 a 27 dez');
    expect(composed.body).toBe('Casa Exemplo: 75% (3 feitas, 1 perdidas). Você: \u2014.');
    expect(composed.items[0].dedupeKey).toBe('ROUTINE_REPORT:family-1:WEEK:2026-12-21:2026-11-23');
  });

  it('SHOULD never be an urgent notice', () => {
    expect(() => composeUrgent(report, 'en-US')).toThrow(
      'ROUTINE_REPORT is never an urgent notice',
    );
  });
});
