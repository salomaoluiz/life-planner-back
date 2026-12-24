import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';

import {
  dayLineText,
  joinNames,
  lateText,
  previewTitle,
  reminderText,
  summaryLine,
  summaryTitle,
  turnText,
} from './index';

function item(snapshot: Partial<NotificationItemInput['snapshot']>): NotificationItemInput {
  return {
    dueDate: '2026-12-24',
    module: 'ROUTINE',
    owner: 'FAMILY',
    ownerId: 'family-1',
    route: '/routines/today',
    snapshot: { description: 'x', routineName: 'Casa', whose: 'MINE', ...snapshot },
    sourceId: 's',
    state: 'DUE_TODAY',
    type: 'ROUTINE_REMINDER',
  } as NotificationItemInput;
}
const trash = item({ taskName: 'Tirar o lixo', timeOfDay: '20:00' });

describe('RoutineNoticeCopy', () => {
  it('SHOULD write one task as its name and "Agora · Casa · sua vez" (pt-BR) and "Now · Casa · your turn" (en-US)', () => {
    expect(reminderText([trash], 'pt-BR')).toEqual({
      body: 'Agora · Casa · sua vez',
      title: 'Tirar o lixo',
    });
    expect(reminderText([trash], 'en-US').body).toBe('Now · Casa · your turn');
  });

  it('SHOULD write three tasks as "3 tarefas agora" with the names and "e mais N" past three', () => {
    const names = ['Ração da Mel', 'Regar as plantas', 'Tomar vitamina'].map((taskName) =>
      item({ taskName }),
    );

    expect(reminderText(names, 'pt-BR')).toEqual({
      body: 'Ração da Mel, Regar as plantas e Tomar vitamina',
      title: '3 tarefas agora',
    });
    expect(reminderText(names, 'en-US')).toEqual({
      body: 'Ração da Mel, Regar as plantas and Tomar vitamina',
      title: '3 tasks now',
    });

    const five = ['A', 'B', 'C', 'D', 'E'].map((taskName) => item({ taskName }));

    expect(reminderText(five, 'pt-BR').body).toBe('A, B, C e mais 2');
    expect(reminderText(five, 'en-US').body).toBe('A, B, C and 2 more');
  });

  it('SHOULD say who can do it: any member, several and personal (no trailing separator)', () => {
    const any = item({ taskName: 'Regar as plantas', whose: 'ANY_MEMBER' });
    const several = item({ partnerName: 'Pedro', taskName: 'Regar', whose: 'SEVERAL' });
    const many = item({ more: 2, partnerName: 'Pedro', taskName: 'Regar', whose: 'SEVERAL' });
    const personal = item({ taskName: 'Correr', whose: 'PERSONAL' });

    expect(reminderText([any], 'pt-BR').body).toBe('Agora · Casa · qualquer um pode fazer');
    expect(reminderText([several], 'pt-BR').body).toBe('Agora · Casa · você e Pedro');
    expect(reminderText([many], 'pt-BR').body).toBe('Agora · Casa · você e Pedro e mais 2');
    expect(reminderText([many], 'en-US').body).toBe('Now · Casa · you and Pedro and 2 more');
    expect(reminderText([personal], 'pt-BR').body).toBe('Agora · Casa');
  });

  it('SHOULD write the overdue push single and grouped', () => {
    expect(lateText([trash], 'pt-BR')).toEqual({
      body: 'Era às 20:00 · Casa · sua vez',
      title: 'Tirar o lixo está atrasada',
    });
    expect(lateText([trash], 'en-US')).toEqual({
      body: 'It was at 20:00 · Casa · your turn',
      title: 'Tirar o lixo is overdue',
    });
    expect(lateText([trash, item({ taskName: 'B' })], 'pt-BR')).toEqual({
      body: 'Tirar o lixo e B',
      title: '2 tarefas atrasadas',
    });
    expect(lateText([trash, item({ taskName: 'B' })], 'en-US').title).toBe('2 tasks overdue');
  });

  it('SHOULD write the turn alert for the person and for the others', () => {
    const turn = item({
      count: 3,
      memberId: 'pedro',
      memberName: 'Pedro',
      missedDates: ['2026-12-21', '2026-12-16', '2026-12-18'],
      mode: 'ROTATION',
      taskName: 'Tirar o lixo',
    });

    expect(turnText(turn, 'pedro', 'pt-BR')).toEqual({
      body: 'Casa · rodízio. Se não der, peça uma troca.',
      title: 'Você não fez Tirar o lixo nas últimas 3 vezes',
    });
    expect(turnText(turn, 'ana', 'pt-BR')).toEqual({
      body: 'Casa · rodízio · perdidas qua 16, sex 18 e seg 21',
      title: 'Pedro não fez Tirar o lixo nas últimas 3 vezes',
    });
    expect(turnText(turn, 'ana', 'en-US')).toEqual({
      body: 'Casa · rotation · missed Wed 16, Fri 18 and Mon 21',
      title: 'Pedro did not do Tirar o lixo the last 3 times',
    });
    expect(turnText(turn, 'pedro', 'en-US').body).toBe(
      "Casa · rotation. If you can't, ask for a swap.",
    );
    expect(
      turnText({ ...turn, snapshot: { ...turn.snapshot, mode: 'ASSIGNEE' } }, 'pedro', 'pt-BR')
        .body,
    ).toContain('responsável');
  });

  it('SHOULD write the summary body entry and the line texts', () => {
    expect(summaryLine({ overdue: 1, timed: 3, today: 5 }, 'pt-BR')).toBe(
      'Rotinas: 5 suas (3 com hora), 1 atrasada',
    );
    expect(summaryLine({ overdue: 1, timed: 3, today: 5 }, 'en-US')).toBe(
      'Routines: 5 yours (3 timed), 1 overdue',
    );
    expect(summaryLine({ overdue: 2, timed: 0, today: 0 }, 'pt-BR')).toBe('Rotinas: 2 atrasadas');
    expect(summaryLine({ timed: 0, today: 4 }, 'pt-BR')).toBe('Rotinas: 4 suas');
    expect(dayLineText('TODAY', { count: 5, timed: 3 }, 'pt-BR')).toBe(
      'Hoje: 5 tarefas suas (3 com hora)',
    );
    expect(dayLineText('OVERDUE', { count: 1, timed: 0 }, 'pt-BR')).toBe('1 atrasada');
    expect(dayLineText('TODAY', { count: 2, timed: 0 }, 'en-US')).toBe('Today: 2 of your tasks');
  });

  it('SHOULD write the summary title with and without other items', () => {
    expect(summaryTitle({ others: 0, routine: 5, urgent: 1 }, 'pt-BR')).toBe(
      'Hoje: 1 vence, 5 tarefas de rotina',
    );
    expect(summaryTitle({ others: 0, routine: 5, urgent: 2 }, 'pt-BR')).toBe(
      'Hoje: 2 vencem, 5 tarefas de rotina',
    );
    expect(summaryTitle({ others: 0, routine: 5, urgent: 1 }, 'en-US')).toBe(
      'Today: 1 due, 5 routine tasks',
    );
    expect(summaryTitle({ others: 0, routine: 5, urgent: 0 }, 'pt-BR')).toBe(
      'Hoje: 5 tarefas de rotina',
    );
    expect(summaryTitle({ others: 0, routine: 5, urgent: 0 }, 'en-US')).toBe(
      'Today: 5 routine tasks',
    );
    expect(summaryTitle({ others: 3, routine: 1, urgent: 0 }, 'pt-BR')).toBe(
      'Hoje: 3 avisos, 1 tarefa de rotina',
    );
  });

  it('SHOULD join names', () => {
    expect(joinNames([], 'pt-BR')).toBe('');
    expect(joinNames(['A'], 'pt-BR')).toBe('A');
    expect(joinNames(['A', 'B'], 'en-US')).toBe('A and B');
  });

  it('SHOULD title the rows of the today preview', () => {
    expect(previewTitle({ count: 1, kind: 'REMINDER', names: ['Regar'] }, 'pt-BR')).toBe('Regar');
    expect(previewTitle({ count: 3, kind: 'REMINDER', names: [] }, 'pt-BR')).toBe(
      '3 tarefas agora',
    );
    expect(previewTitle({ count: 3, kind: 'REMINDER', names: [] }, 'en-US')).toBe('3 tasks now');
    expect(previewTitle({ count: 1, kind: 'LATE', names: ['Tirar o lixo'] }, 'pt-BR')).toBe(
      'Tirar o lixo está atrasada',
    );
    expect(previewTitle({ count: 2, kind: 'LATE', names: [] }, 'pt-BR')).toBe(
      '2 tarefas atrasadas',
    );
    expect(previewTitle({ count: 2, kind: 'LATE', names: [] }, 'en-US')).toBe('2 tasks overdue');
    expect(
      previewTitle(
        { count: 1, kind: 'SUMMARY', names: [], summary: { overdue: 1, today: 5 } },
        'pt-BR',
      ),
    ).toBe('Resumo: 5 tarefas suas hoje, 1 atrasada');
    expect(
      previewTitle(
        { count: 1, kind: 'SUMMARY', names: [], summary: { overdue: 2, today: 1 } },
        'en-US',
      ),
    ).toBe('Summary: 1 task of yours today, 2 overdue');
    expect(
      previewTitle(
        { count: 1, kind: 'SUMMARY', names: [], summary: { overdue: 1, today: 0 } },
        'pt-BR',
      ),
    ).toBe('Resumo: 1 atrasada');
  });
});
