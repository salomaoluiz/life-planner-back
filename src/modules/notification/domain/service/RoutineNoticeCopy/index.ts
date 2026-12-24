import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationLocale } from '@notification/domain/enum';

// Spec 180 FR 9, 11-16, 20: the push texts of the routine notices, pure and in the recipient's locale (the wording is the one
// of the spec keys `push.routine.*` and `summary.routine.*`). Never notes, skip reasons or descriptions.
export interface RoutineText {
  body: string;
  title: string;
}

const WEEKDAYS: Record<NotificationLocale, string[]> = {
  'en-US': ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  'pt-BR': ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'],
};
const NAMES_MAX = 3;
const SEPARATOR = ' · ';

function andOf(locale: NotificationLocale): string {
  return locale === 'en-US' ? 'and' : 'e';
}
function moreOf(count: number, locale: NotificationLocale): string {
  return locale === 'en-US' ? `and ${count} more` : `e mais ${count}`;
}
// "A, B e C" / "A e B" / "A"; past three names "A, B, C e mais N".
export function joinNames(names: string[], locale: NotificationLocale): string {
  if (names.length > NAMES_MAX) {
    return `${names.slice(0, NAMES_MAX).join(', ')} ${moreOf(names.length - NAMES_MAX, locale)}`;
  }

  if (names.length < 2) {
    return names.join('');
  }

  return `${names.slice(0, -1).join(', ')} ${andOf(locale)} ${names[names.length - 1]}`;
}

function weekdayLabel(date: string, locale: NotificationLocale): string {
  const weekday = new Date(Date.parse(`${date}T00:00:00.000Z`)).getUTCDay();

  return `${WEEKDAYS[locale][weekday]} ${Number(date.slice(8, 10))}`;
}
// "your turn", "anyone can do it", "you and Pedro" (the first other assignee; `more` = the assignees beyond him, "you and Pedro
// and 2 more"); a personal routine has none, so no trailing separator.
// "5 tarefas agora" / "5 tarefas atrasadas".
function manyTitle(count: number, kind: 'late' | 'now', locale: NotificationLocale): string {
  if (locale === 'en-US') {
    return kind === 'now' ? `${count} tasks now` : `${count} tasks overdue`;
  }

  return kind === 'now' ? `${count} tarefas agora` : `${count} tarefas atrasadas`;
}
// "overdue" in English, "atrasada(s)" in Portuguese.
function lineOf(parts: string[]): string {
  return parts.filter((part) => part !== '').join(SEPARATOR);
}
function modeWord(mode: 'ASSIGNEE' | 'ROTATION' | undefined, locale: NotificationLocale): string {
  if (mode === 'ROTATION') {
    return locale === 'en-US' ? 'rotation' : 'rodízio';
  }

  return locale === 'en-US' ? 'assignee' : 'responsável';
}
function overdueWord(count: number, locale: NotificationLocale): string {
  if (locale === 'en-US') {
    return 'overdue';
  }

  return count === 1 ? 'atrasada' : 'atrasadas';
}
function whoseOf(item: NotificationItemInput, locale: NotificationLocale): string {
  const en = locale === 'en-US';
  const { more = 0, partnerName = '', whose } = item.snapshot;

  switch (whose) {
    case 'ANY_MEMBER':
      return en ? 'anyone can do it' : 'qualquer um pode fazer';
    case 'MINE':
      return en ? 'your turn' : 'sua vez';
    case 'SEVERAL': {
      const rest = more > 0 ? ` ${moreOf(more, locale)}` : '';

      return `${en ? 'you and' : 'você e'} ${partnerName}${rest}`.trim();
    }
    default:
      return '';
  }
}

// `Agora · Casa · sua vez` (one task, title = the task) or `3 tarefas agora` + "A, B e C" (several).
export function reminderText(
  items: NotificationItemInput[],
  locale: NotificationLocale,
): RoutineText {
  const en = locale === 'en-US';

  if (items.length === 1) {
    const [item] = items;

    return {
      body: lineOf([en ? 'Now' : 'Agora', item.snapshot.routineName ?? '', whoseOf(item, locale)]),
      title: item.snapshot.taskName ?? '',
    };
  }

  return {
    body: joinNames(
      items.map((item) => item.snapshot.taskName ?? ''),
      locale,
    ),
    title: en ? `${items.length} tasks now` : `${items.length} tarefas agora`,
  };
}
// `Tirar o lixo está atrasada` / `Era às 20:00 · Casa · sua vez`, or `N tarefas atrasadas` + the names.
export function lateText(items: NotificationItemInput[], locale: NotificationLocale): RoutineText {
  const en = locale === 'en-US';

  if (items.length === 1) {
    const [item] = items;

    return {
      body: lineOf([
        `${en ? 'It was at' : 'Era às'} ${item.snapshot.timeOfDay ?? ''}`,
        item.snapshot.routineName ?? '',
        whoseOf(item, locale),
      ]),
      title: `${item.snapshot.taskName ?? ''} ${en ? 'is overdue' : 'está atrasada'}`,
    };
  }

  return {
    body: joinNames(
      items.map((item) => item.snapshot.taskName ?? ''),
      locale,
    ),
    title: en ? `${items.length} tasks overdue` : `${items.length} tarefas atrasadas`,
  };
}
// The 179 turn alert: the member of the streak gets the gentler copy, the others name them. `recipientId` is the user it goes to.
export function turnText(
  item: NotificationItemInput,
  recipientId: string,
  locale: NotificationLocale,
): RoutineText {
  const en = locale === 'en-US';
  const {
    count = 0,
    memberId,
    memberName = '',
    missedDates = [],
    mode,
    routineName = '',
    taskName = '',
  } = item.snapshot;
  const where = lineOf([routineName, modeWord(mode, locale)]);

  if (memberId === recipientId) {
    return {
      body: `${where}${en ? ". If you can't, ask for a swap." : '. Se não der, peça uma troca.'}`,
      title: en
        ? `You did not do ${taskName} the last ${count} times`
        : `Você não fez ${taskName} nas últimas ${count} vezes`,
    };
  }

  const dates = joinNames(
    [...missedDates].sort().map((date) => weekdayLabel(date, locale)),
    locale,
  );

  return {
    body: lineOf([where, dates === '' ? '' : `${en ? 'missed' : 'perdidas'} ${dates}`]),
    title: en
      ? `${memberName} did not do ${taskName} the last ${count} times`
      : `${memberName} não fez ${taskName} nas últimas ${count} vezes`,
  };
}
// The body entry of the daily summary: `Rotinas: 5 suas (3 com hora), 1 atrasada`.
export function summaryLine(
  lines: { overdue?: number; timed: number; today: number },
  locale: NotificationLocale,
): string {
  const en = locale === 'en-US';
  const parts: string[] = [];

  if (lines.today > 0) {
    const timed = lines.timed > 0 ? ` (${lines.timed} ${en ? 'timed' : 'com hora'})` : '';

    parts.push(`${lines.today} ${en ? 'yours' : 'suas'}${timed}`);
  }

  if ((lines.overdue ?? 0) > 0) {
    parts.push(`${lines.overdue} ${overdueWord(lines.overdue as number, locale)}`);
  }

  return `${en ? 'Routines' : 'Rotinas'}: ${parts.join(', ')}`;
}
// The text a `ROUTINE_DAY` line keeps in its snapshot (the center renders the labels apart): `Hoje: 5 tarefas suas (3 com hora)`.
export function dayLineText(
  source: 'OVERDUE' | 'TODAY',
  line: { count: number; timed: number },
  locale: NotificationLocale,
): string {
  const en = locale === 'en-US';

  if (source === 'OVERDUE') {
    return en
      ? `${line.count} overdue`
      : `${line.count} ${line.count === 1 ? 'atrasada' : 'atrasadas'}`;
  }

  const timed = line.timed > 0 ? ` (${line.timed} ${en ? 'with a time' : 'com hora'})` : '';

  return en
    ? `Today: ${line.count} of your tasks${timed}`
    : `Hoje: ${line.count} tarefas suas${timed}`;
}
// The summary title when routine lines exist (decision 6): `Hoje: 1 vence, 5 tarefas de rotina` / only routine `Hoje: 5 tarefas de rotina`.
export function summaryTitle(
  counts: { others: number; routine: number; urgent: number },
  locale: NotificationLocale,
): string {
  const en = locale === 'en-US';
  const tasks = en
    ? `${counts.routine} routine ${counts.routine === 1 ? 'task' : 'tasks'}`
    : `${counts.routine} ${counts.routine === 1 ? 'tarefa' : 'tarefas'} de rotina`;
  const head = en ? 'Today' : 'Hoje';

  if (counts.urgent > 0) {
    const due = en
      ? `${counts.urgent} due`
      : `${counts.urgent} ${counts.urgent === 1 ? 'vence' : 'vencem'}`;

    return `${head}: ${due}, ${tasks}`;
  }

  if (counts.others > 0) {
    return `${head}: ${counts.others} ${en ? 'notices' : 'avisos'}, ${tasks}`;
  }

  return `${head}: ${tasks}`;
}

// Spec 180 FR 24: the title of a row of "Hoje você receberia" (the preview of today's routine pushes), in the viewer's language.
export function previewTitle(
  row: {
    count: number;
    kind: 'LATE' | 'REMINDER' | 'SUMMARY';
    names: string[];
    summary?: { overdue: number; today: number };
  },
  locale: NotificationLocale,
): string {
  const en = locale === 'en-US';

  if (row.kind === 'REMINDER') {
    return row.count === 1 ? (row.names[0] ?? '') : manyTitle(row.count, 'now', locale);
  }

  if (row.kind === 'LATE') {
    return row.count === 1
      ? `${row.names[0] ?? ''} ${en ? 'is overdue' : 'está atrasada'}`
      : manyTitle(row.count, 'late', locale);
  }

  const { overdue = 0, today = 0 } = row.summary ?? {};
  const parts: string[] = [];

  if (today > 0) {
    parts.push(
      en
        ? `${today} ${today === 1 ? 'task' : 'tasks'} of yours today`
        : `${today} ${today === 1 ? 'tarefa sua' : 'tarefas suas'} hoje`,
    );
  }

  if (overdue > 0) {
    parts.push(
      en ? `${overdue} overdue` : `${overdue} ${overdue === 1 ? 'atrasada' : 'atrasadas'}`,
    );
  }

  return `${en ? 'Summary' : 'Resumo'}: ${parts.join(', ')}`;
}
