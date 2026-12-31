import { Injectable } from '@nestjs/common';

import { CollectRequest, INoticeCollector } from '@api/notification/v1/collectors/types';
import { FindFamilyMemberUserIdsUseCase } from '@family/application/use-case/FindFamilyMemberUserIdsUseCase';
import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { reportBody } from '@notification/domain/service/RoutineReportCopy';
import {
  GetRoutineReportForUsersUseCase,
  ReportNoticeEntry,
} from '@routine/application/use-case/GetRoutineReportForUsersUseCase';
import { periodsEndingBefore } from '@routine/domain/service/ReportNotice';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const DEFAULT_LOCALE = 'pt-BR';
const DEFAULT_TIME_ZONE = 'America/Sao_Paulo';
const PERSONAL = 'PERSONAL';

// Spec 183 FR 21-23: the report push of the week that ended (Monday) and of the month that ended (day 1), one item per owner and
// period, addressed to the user only. Summary mode only, only for users with `ROUTINE_REPORT` on (it is off by default), and only
// on a local date that closes a period: any other day reads nothing. ONE batched read per group of users with the same local date.
@Injectable()
export class RoutineReportNoticeCollector implements INoticeCollector {
  constructor(
    private readonly findFamilyMemberUserIdsUseCase: FindFamilyMemberUserIdsUseCase,
    private readonly getRoutineReportForUsersUseCase: GetRoutineReportForUsersUseCase,
  ) {}

  async collect(request: CollectRequest): Promise<NotificationItemInput[]> {
    const { disabledTypesByUser, ownersByUser = {}, userIds = [] } = request;

    if (
      request.mode !== 'summary' ||
      disabledTypesByUser === undefined ||
      periodsEndingBefore(request.localDate).length === 0
    ) {
      return [];
    }

    const targets = userIds.filter(
      (userId) =>
        (ownersByUser[userId] ?? []).length > 0 &&
        disabledTypesByUser[userId] !== undefined &&
        !disabledTypesByUser[userId].includes('ROUTINE_REPORT'),
    );

    if (targets.length === 0) {
      return [];
    }

    const familyIds = [
      ...new Set(
        targets.flatMap((userId) =>
          ownersByUser[userId]
            .filter((owner) => owner.owner === OwnerType.FAMILY)
            .map((owner) => owner.ownerId),
        ),
      ),
    ];
    const members =
      familyIds.length === 0
        ? new Map<string, string[]>()
        : await this.findFamilyMemberUserIdsUseCase.execute({ familyIds });
    const entries = await this.getRoutineReportForUsersUseCase.execute({
      now: request.now ?? new Date(),
      users: targets.map((userId) => ({
        accessibleOwners: ownersByUser[userId],
        memberIdsByFamily: new Map(
          ownersByUser[userId]
            .filter((owner) => owner.owner === OwnerType.FAMILY)
            .map((owner) => [owner.ownerId, members.get(owner.ownerId) ?? []]),
        ),
        timeZone: request.timeZones?.[userId] ?? DEFAULT_TIME_ZONE,
        userId,
      })),
    });

    return targets.flatMap((userId) =>
      (entries.get(userId) ?? []).map((entry) => this.itemOf(userId, entry, request)),
    );
  }

  private itemOf(
    userId: string,
    entry: ReportNoticeEntry,
    request: CollectRequest,
  ): NotificationItemInput {
    const locale = request.locales?.[userId] ?? DEFAULT_LOCALE;
    const family = entry.owner.type === OwnerType.FAMILY;
    const ownerKey = family ? entry.owner.id : PERSONAL;
    const snapshot: NotificationItemInput['snapshot'] = {
      description: '',
      done: entry.done,
      mine: entry.mine,
      missed: entry.missed,
      ...(family
        ? {
            ownerName:
              request.ownerNames[entry.owner.id] ?? (locale === 'en-US' ? 'Family' : 'Família'),
          }
        : {}),
      periodEnd: entry.end,
      periodStart: entry.start,
      reportKind: entry.kind,
      reportRate: entry.rate,
      routineEvent: 'REPORT',
    };

    return {
      dueDate: request.localDate,
      module: 'ROUTINE',
      owner: entry.owner.type,
      ownerId: entry.owner.id,
      route: `/routines/summary?kind=${entry.kind}&start=${entry.start}&owner=${ownerKey}`,
      snapshot: { ...snapshot, description: reportBody(snapshot, locale) },
      sourceId: `${ownerKey}:${entry.kind}:${entry.start}`,
      state: 'DUE_TODAY',
      type: 'ROUTINE_REPORT',
      userIds: [userId],
    };
  }
}
