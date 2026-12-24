import { Inject } from '@nestjs/common';

import { INotificationDeviceRepository } from '@notification/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 180 FR 3: the users (among `userIds`) that have at least one enabled device, ONE read; no ids is no query.
export class FindUsersWithDeviceUseCase implements UseCaseWithParams<
  { userIds: string[] },
  Set<string>
> {
  constructor(
    @Inject('INotificationDeviceRepository')
    private readonly repository: INotificationDeviceRepository,
  ) {}

  async execute(params: { userIds: string[] }): Promise<Set<string>> {
    if (params.userIds.length === 0) {
      return new Set();
    }

    return new Set(await this.repository.findUserIdsWithDevice([...new Set(params.userIds)]));
  }
}
