import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationLocale } from '@notification/domain/enum';

// Spec 190 FR 19: the texts of the `ROUTINE_COMMENT` notices, composed when the notice is written, in the locale of the
// recipient. Only first names, the task name, a short date and an excerpt of the text.
export type CommentNoticeKind = 'GROUPED_MENTION' | 'GROUPED' | 'MENTION' | 'OWNER';

const TITLE_MAX = 120;
const BODY_MAX = 300;

export function kindOf(snapshot: { count?: number; mentioned?: boolean }): CommentNoticeKind {
  if ((snapshot.count ?? 1) > 1) {
    return snapshot.mentioned === true ? 'GROUPED_MENTION' : 'GROUPED';
  }

  return snapshot.mentioned === true ? 'MENTION' : 'OWNER';
}

function cut(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
function first(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}
function sentence(input: {
  actorName: string;
  count: number;
  excerpt: string;
  kind: CommentNoticeKind;
  locale: NotificationLocale;
  shortDate: string;
  taskName: string;
}): string {
  const { count, excerpt, kind, shortDate, taskName } = input;
  const who = first(input.actorName);
  const en = input.locale === 'en-US';
  const on = shortDate === '' ? '' : ` (${shortDate})`;

  switch (kind) {
    case 'GROUPED':
      return en
        ? `${count} new comments on ${taskName}${on}`
        : `${count} novos comentários em ${taskName}${on}`;
    case 'GROUPED_MENTION':
      return en
        ? `${count} new comments on ${taskName}${on}, mentioning you`
        : `${count} novos comentários em ${taskName}${on}, com menção a você`;
    case 'MENTION':
      return en
        ? `${who} mentioned you on ${taskName}: ${excerpt}`
        : `${who} mencionou você em ${taskName}: ${excerpt}`;
    default:
      return en
        ? `${who} commented on ${taskName}${on}: ${excerpt}`
        : `${who} comentou em ${taskName}${on}: ${excerpt}`;
  }
}

export const RoutineCommentNoticeCopy = {
  // The text of a notice item: the kind comes from the snapshot (`count`, `mentioned`), `when` is the short date.
  fromItem(
    item: NotificationItemInput,
    locale: NotificationLocale,
  ): { body: string; title: string } {
    const {
      actorName = '',
      count = 1,
      excerpt = '',
      mentioned,
      taskName = '',
      when = '',
    } = item.snapshot;

    return RoutineCommentNoticeCopy.text({
      actorName,
      count,
      excerpt,
      kind: kindOf({ count, mentioned }),
      locale,
      shortDate: when,
      taskName,
    });
  },
  text(input: {
    actorName: string;
    count: number;
    excerpt: string;
    kind: CommentNoticeKind;
    locale: NotificationLocale;
    shortDate: string;
    taskName: string;
  }): { body: string; title: string } {
    const text = sentence(input);

    return { body: cut(text, BODY_MAX), title: cut(text, TITLE_MAX) };
  },
};
