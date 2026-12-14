import { Inject } from '@nestjs/common';

import { NotificationPreferences } from '@notification/domain/entity/NotificationPreferences';
import { INotificationPreferenceRepository } from '@notification/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface NotificationUser {
  disabledFamilyIds: Set<string>;
  preferences: NotificationPreferences;
}

// Spec 157: the preferences and family switches of given users (the reminder step starts from the users a source names,
// not from the ones due for the summary). Two reads for any number of users.
export class FindNotificationUsersUseCase implements UseCaseWithParams<
  { userIds: string[] },
  NotificationUser[]
> {
  constructor(
    @Inject('INotificationPreferenceRepository')
    private readonly repository: INotificationPreferenceRepository,
  ) {}

  async execute(input: { userIds: string[] }): Promise<NotificationUser[]> {
    if (input.userIds.length === 0) {
      return [];
    }

    const [preferences, disabled] = await Promise.all([
      this.repository.findMany(input.userIds),
      this.repository.findDisabledFamilyIds(input.userIds),
    ]);

    return preferences.map((item) => ({
      disabledFamilyIds: disabled.get(item.userId) ?? new Set<string>(),
      preferences: item,
    }));
  }
}
