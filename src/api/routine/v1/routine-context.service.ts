import { Injectable } from '@nestjs/common';

import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetCategoryIconsUseCase } from '@finance/application/use-case/GetCategoryIconsUseCase';
import { GetNotificationPreferencesUseCase } from '@notification/application/use-case/GetNotificationPreferencesUseCase';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { clockIn, LocalClock, resolveTimeZone } from '@routine/domain/service/LocalDay';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 184: what every routines write route resolves before calling a use case (who the caller is, the owners they read, the clock of
// their time zone and the icon catalog). `RoutineService` keeps its own private copies (folding them here is a follow-up refactor).
@Injectable()
export class RoutineContextService {
  constructor(
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly getNotificationPreferencesUseCase: GetNotificationPreferencesUseCase,
    private readonly getCategoryIconsUseCase: GetCategoryIconsUseCase,
  ) {}

  // The caller plus every family they belong to (archived ones included, read only).
  async access(
    userId: string,
  ): Promise<{ accessibleOwners: OwnerAccess[]; familyNames: Map<string, string> }> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);

    return {
      accessibleOwners: [
        { owner: OwnerType.USER, ownerId: userId },
        ...families.map(({ archived, familyId }) => ({
          archived,
          owner: OwnerType.FAMILY,
          ownerId: familyId,
        })),
      ],
      familyNames: new Map(families.map(({ familyId, name }) => [familyId, name])),
    };
  }

  // "Today" and the minute of the day follow the time zone of the user's preferences (spec 124).
  async clock(userId: string): Promise<{ timeZone: string } & LocalClock> {
    const { preferences } = await this.getNotificationPreferencesUseCase.execute({ userId });
    const timeZone = resolveTimeZone(preferences.timeZone);

    return { ...clockIn(timeZone, new Date()), timeZone };
  }

  // An icon is checked against the shared catalog only when the request sends one.
  async iconCatalog(icon: unknown): Promise<string[] | undefined> {
    if (typeof icon !== 'string') {
      return undefined;
    }

    const icons = await this.getCategoryIconsUseCase.execute({});

    return icons.map((entry) => entry.name);
  }
}
