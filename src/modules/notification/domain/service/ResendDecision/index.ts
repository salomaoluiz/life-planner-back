import { ResendCandidate } from '@notification/domain/entity/NotificationEntity';
import { isInsideQuietHours, localMoment } from '@notification/domain/service/NotificationClock';

export type ResendDecision = 'DROP' | 'SEND';

// Spec 131 FR 5: a due resend is sent only when none of these holds. `stop` already folds the three facts the database
// answers (a sibling delivery is DELIVERED, the notice was read, a device of the user was seen after the notice).
// DROP takes the delivery out of the queue without sending.
export function decideResend(candidate: ResendCandidate, now: Date): ResendDecision {
  if (candidate.stop) {
    return 'DROP';
  }

  const local = localMoment(now, candidate.timeZone);

  // A new day has its own summary.
  if (candidate.localDate !== local.date) {
    return 'DROP';
  }

  return isInsideQuietHours(local.minute, candidate.quietStartMinute, candidate.quietEndMinute)
    ? 'DROP'
    : 'SEND';
}
