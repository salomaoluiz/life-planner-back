// Spec 190 FR 20: the first comment to a recipient on an occurrence is delivered right away; later ones inside the 5 minute
// window fold into ONE pending notice delivered when the window after the previous delivery ends.
export type CommentPushPlan =
  | { action: 'CREATE'; pushAt: Date }
  | { action: 'FOLD'; count: number; mentioned: boolean };

// COMMENT_PUSH_GROUP_MINUTES of the routine enum (own copy: modules do not import each other).
const COMMENT_PUSH_GROUP_MINUTES = 5;
const WINDOW_MS = COMMENT_PUSH_GROUP_MINUTES * 60_000;

export function plan(input: {
  lastPushAt: Date | null;
  mentioned: boolean;
  now: Date;
  pendingGroup: { count: number; mentioned: boolean; pushAt: Date } | null;
  quietNotBefore: Date;
}): CommentPushPlan {
  const { lastPushAt, now, pendingGroup, quietNotBefore } = input;

  if (pendingGroup !== null && pendingGroup.pushAt.getTime() > now.getTime()) {
    return {
      action: 'FOLD',
      count: pendingGroup.count + 1,
      mentioned: pendingGroup.mentioned || input.mentioned,
    };
  }

  if (lastPushAt === null || now.getTime() - lastPushAt.getTime() >= WINDOW_MS) {
    return { action: 'CREATE', pushAt: latest(now, quietNotBefore) };
  }

  return {
    action: 'CREATE',
    pushAt: latest(new Date(lastPushAt.getTime() + WINDOW_MS), quietNotBefore),
  };
}

function latest(a: Date, b: Date): Date {
  return a.getTime() >= b.getTime() ? a : b;
}
// One window per recipient and occurrence: the window start is the delivery instant of its first notice.
export function windowKey(
  taskId: string,
  dueDate: string,
  recipientId: string,
  windowStart: Date,
): string {
  return `ROUTINE_COMMENT:${taskId}:${dueDate}:${recipientId}:${windowStart.toISOString()}`;
}

export const CommentPushGroup = { plan, windowKey };
