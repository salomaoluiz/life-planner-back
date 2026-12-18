import { Inject } from '@nestjs/common';

import { NotificationLocale } from '@notification/domain/enum';
import { INotificationPreferenceRepository } from '@notification/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 165: the language of one user's API texts (reinvestment description), from the notification preferences row
// (missing row = pt-BR default). One read.
export class GetNotificationLocaleUseCase implements UseCaseWithParams<
  { userId: string },
  NotificationLocale
> {
  constructor(
    @Inject('INotificationPreferenceRepository')
    private readonly repository: INotificationPreferenceRepository,
  ) {}

  async execute(input: { userId: string }): Promise<NotificationLocale> {
    const preferences = await this.repository.find(input.userId);

    return preferences.locale;
  }
}
