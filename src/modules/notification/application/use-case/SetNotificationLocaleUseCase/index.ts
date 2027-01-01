import { Inject } from '@nestjs/common';

import { NotificationLocale } from '@notification/domain/enum';
import { INotificationPreferenceRepository } from '@notification/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Fix 14: the language the user chose becomes the language of the push notices. Only the locale is written.
export class SetNotificationLocaleUseCase implements UseCaseWithParams<
  { locale: NotificationLocale; userId: string },
  void
> {
  constructor(
    @Inject('INotificationPreferenceRepository')
    private readonly preferences: INotificationPreferenceRepository,
  ) {}

  async execute(input: { locale: NotificationLocale; userId: string }): Promise<void> {
    await this.preferences.save(input.userId, { locale: input.locale });
  }
}
