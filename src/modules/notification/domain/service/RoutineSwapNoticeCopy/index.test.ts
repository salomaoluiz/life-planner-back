import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';

import { RoutineSwapNoticeCopy, whenLabel } from './index';

function item(snapshot: Partial<NotificationItemInput['snapshot']>): NotificationItemInput {
  return {
    dueDate: '2026-12-25',
    module: 'ROUTINE',
    owner: 'FAMILY' as never,
    ownerId: 'family-1',
    route: '/routines/today?date=2026-12-25&request=r1',
    snapshot: {
      actorName: 'Marina',
      description: 'Take out the trash',
      taskName: 'Take out the trash',
      when: 'today 20:00',
      ...snapshot,
    },
    sourceId: 'r1:REQUEST',
    state: 'DUE_TODAY',
    type: 'ROUTINE_SWAP',
  };
}

describe('RoutineSwapNoticeCopy.text', () => {
  it('SHOULD write the five texts of the spec in English', () => {
    function text(snapshot: Partial<NotificationItemInput['snapshot']>) {
      return RoutineSwapNoticeCopy.text(item(snapshot), 'en-US').body;
    }

    expect(text({ swapEvent: 'REQUEST', swapKind: 'PASS' })).toBe(
      'Marina asks you to take a task: Take out the trash · today 20:00. Tap to accept or refuse.',
    );
    expect(
      text({
        swapEvent: 'REQUEST',
        swapKind: 'SWAP',
        theirsName: 'Litter box',
        yoursName: 'Plants',
      }),
    ).toBe('Marina proposes a swap: Litter box for Plants.');
    expect(text({ swapEvent: 'ACCEPTED' })).toBe('Marina took "Take out the trash" today 20:00.');
    expect(text({ swapEvent: 'REFUSED' })).toBe('Marina refused "Take out the trash" today 20:00.');
    expect(text({ ownerName: 'Pedro', swapEvent: 'CHANGED' })).toBe(
      'Marina changed "Take out the trash" today 20:00 to Pedro.',
    );
  });

  it('SHOULD write the five texts of the spec in Portuguese', () => {
    function text(snapshot: Partial<NotificationItemInput['snapshot']>) {
      return RoutineSwapNoticeCopy.text(item({ when: 'hoje 20:00', ...snapshot }), 'pt-BR').body;
    }

    expect(text({ swapEvent: 'REQUEST', swapKind: 'PASS' })).toBe(
      'Marina pede para você pegar uma tarefa: Take out the trash · hoje 20:00. Toque para aceitar ou recusar.',
    );
    expect(
      text({ swapEvent: 'REQUEST', swapKind: 'SWAP', theirsName: 'Caixa', yoursName: 'Plantas' }),
    ).toBe('Marina propõe uma troca: Caixa por Plantas.');
    expect(text({ swapEvent: 'ACCEPTED' })).toBe('Marina pegou "Take out the trash" hoje 20:00.');
    expect(text({ swapEvent: 'REFUSED' })).toBe('Marina recusou "Take out the trash" hoje 20:00.');
    expect(text({ ownerName: 'Pedro', swapEvent: 'CHANGED' })).toBe(
      'Marina mudou "Take out the trash" hoje 20:00 para Pedro.',
    );
  });

  it('SHOULD read a TAKEN notice (an open request taken by somebody else) as "X took it"', () => {
    expect(RoutineSwapNoticeCopy.text(item({ swapEvent: 'TAKEN' }), 'en-US').title).toBe(
      'Marina took "Take out the trash" today 20:00.',
    );
  });

  it('SHOULD cut the title at 120 and the body at 300 characters', () => {
    const long = 'x'.repeat(400);
    const text = RoutineSwapNoticeCopy.text(
      item({ swapEvent: 'ACCEPTED', taskName: long }),
      'en-US',
    );

    expect(text.title).toHaveLength(120);
    expect(text.title.endsWith('…')).toBe(true);
    expect(text.body).toHaveLength(300);
  });
});

describe('whenLabel', () => {
  const today = '2026-12-23';

  it.each([
    ['en-US', { kind: 'EXACT', time: '20:00' }, '2026-12-23', 'today 20:00'],
    ['pt-BR', { kind: 'EXACT', time: '20:00' }, '2026-12-23', 'hoje 20:00'],
    ['en-US', { kind: 'ANY' }, '2026-12-24', 'tomorrow'],
    ['pt-BR', { kind: 'ANY' }, '2026-12-24', 'amanhã'],
    ['en-US', { kind: 'PERIOD', period: 'MORNING' }, '2026-12-25', 'Fri 25 · morning'],
    ['pt-BR', { kind: 'PERIOD', period: 'EVENING' }, '2026-12-27', 'dom 27 · noite'],
    ['en-US', { kind: 'EXACT', time: '07:30' }, '2026-12-26', 'Sat 26 · 07:30'],
    ['en-US', { kind: 'ANY' }, '2026-12-30', 'Wed 30'],
  ] as const)('SHOULD render %s %j on %s as "%s"', (locale, time, dueDate, expected) => {
    expect(whenLabel({ dueDate, time, today }, locale)).toBe(expected);
  });

  it('SHOULD fall back to the lowercased period for an unknown period', () => {
    expect(
      whenLabel(
        { dueDate: '2026-12-25', time: { kind: 'PERIOD', period: 'DAWN' } as never, today },
        'en-US',
      ),
    ).toBe('Fri 25 · dawn');
  });
});

describe('RoutineSwapNoticeCopy.text with an empty snapshot', () => {
  it('SHOULD fill the missing names with empty strings instead of "undefined"', () => {
    const empty = { ...item({}), snapshot: {} } as NotificationItemInput;

    expect(RoutineSwapNoticeCopy.text(empty, 'en-US').body).not.toContain('undefined');
    expect(
      RoutineSwapNoticeCopy.text({ ...empty, snapshot: { swapEvent: 'CHANGED' } as never }, 'pt-BR')
        .body,
    ).toContain('para');
  });
});
