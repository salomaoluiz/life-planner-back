import { ReportKind } from '@routine/domain/enum';
import { addDays, weekBounds } from '@routine/domain/service/LocalDay';
import { ReportUnit } from '@routine/domain/service/ReportOccurrences';
import { previousPeriod } from '@routine/domain/service/ReportPeriod';
import { roundRate } from '@routine/domain/service/TaskCompletion';

export interface NoticePeriod {
  end: string;
  kind: ReportKind;
  start: string;
}
export interface NoticeNumbers {
  done: number;
  missed: number;
  // The viewer's rate on their own turns; null without a closed own turn (and on a personal routine).
  mine: null | number;
  rate: null | number;
}

// Spec 183 FR 21: on a Monday the week that ended on Sunday, on day 1 the month that ended, on a Monday the 1st both (week first).
export function periodsEndingBefore(localDate: string): NoticePeriod[] {
  const periods: NoticePeriod[] = [];

  if (weekBounds(localDate).from === localDate) {
    periods.push({
      end: addDays(localDate, -1),
      kind: ReportKind.WEEK,
      start: addDays(localDate, -7),
    });
  }

  if (localDate.endsWith('-01')) {
    periods.push({ kind: ReportKind.MONTH, ...previousPeriod(ReportKind.MONTH, localDate) });
  }

  return periods;
}
// The numbers of the push of one owner and period: the closed units of the owner, and the viewer's own rate.
export function noticeNumbers(input: {
  personal: boolean;
  units: ReportUnit[];
  viewerId: string;
}): NoticeNumbers {
  const { units } = input;
  const done = units.filter((unit) => unit.outcome === 'DONE').length;
  const missed = units.filter((unit) => unit.outcome === 'MISSED').length;
  const own = units.filter((unit) => unit.ownerUserId === input.viewerId);

  return {
    done,
    missed,
    mine: input.personal
      ? null
      : roundRate(
          own.filter((unit) => unit.outcome === 'DONE').length,
          own.filter((unit) => unit.outcome === 'MISSED').length,
        ),
    rate: roundRate(done, missed),
  };
}
