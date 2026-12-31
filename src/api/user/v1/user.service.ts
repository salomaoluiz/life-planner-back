import { Inject, Injectable } from '@nestjs/common';

import { FindMeOutput } from '@api/user/v1/dto/find-me.dto';
import { FindUserByIdOutput } from '@api/user/v1/dto/find-user-by-id.dto';
import { UpdateMeInput } from '@api/user/v1/dto/update-me.dto';
import { UpdateUserInput, UpdateUserOutput } from '@api/user/v1/dto/update-user.dto';
import { GetUserFamiliesUseCase } from '@family/application/use-case/GetUserFamiliesUseCase';
import { SetNotificationLocaleUseCase } from '@notification/application/use-case/SetNotificationLocaleUseCase';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import { captureException } from '@shared/infra/monitoring';
import { FindUserByIdUseCase } from '@user/application/use-case/FindUserByIdUseCase';
import { UpdateUserLanguageUseCase } from '@user/application/use-case/UpdateUserLanguageUseCase';
import { UpdateUserUseCase } from '@user/application/use-case/UpdateUserUseCase';

@Injectable()
export class UserService {
  constructor(
    private readonly findUserByIdUseCase: FindUserByIdUseCase,
    private readonly getUserFamiliesUseCase: GetUserFamiliesUseCase,
    @Inject('ILogger') private readonly logger: ILogger,
    private readonly setNotificationLocaleUseCase: SetNotificationLocaleUseCase,
    private readonly updateUserLanguageUseCase: UpdateUserLanguageUseCase,
    private readonly updateUserUseCase: UpdateUserUseCase,
  ) {}

  async findById(id: string): Promise<FindUserByIdOutput> {
    const user = await this.findUserByIdUseCase.execute({ id });

    return {
      email: user.email,
      id: user.id,
      name: user.name,
      photoUrl: user.photoUrl,
    };
  }

  async findMe(userId: string): Promise<FindMeOutput> {
    const [user, families] = await Promise.all([
      this.findUserByIdUseCase.execute({ id: userId }),
      this.getUserFamiliesUseCase.execute({ userId }),
    ]);

    return {
      email: user.email,
      families: families.map((family) => ({
        id: family.id,
        name: family.name,
        status: family.status,
      })),
      id: user.id,
      language: user.language ?? null,
      name: user.name,
      photoUrl: user.photoUrl,
    };
  }

  async update(id: string, updateUserDto: UpdateUserInput): Promise<UpdateUserOutput> {
    const updatedUser = await this.updateUserUseCase.execute({
      email: updateUserDto.email,
      id,
      name: updateUserDto.name,
      photoUrl: updateUserDto.photoUrl,
    });

    return {
      email: updatedUser.email,
      id: updatedUser.id,
      name: updatedUser.name,
      photoUrl: updatedUser.photoUrl,
    };
  }

  // Fix 14: the token user only. The chosen language also becomes the language of the push notices; a failure of
  // that second write is logged and reported, never returned (the language itself is already saved).
  async updateMe(userId: string, input: UpdateMeInput): Promise<FindMeOutput> {
    await this.updateUserLanguageUseCase.execute({ id: userId, language: input.language });

    try {
      await this.setNotificationLocaleUseCase.execute({ locale: input.language, userId });
    } catch (error) {
      captureException(error, { tags: { fix: '14', step: 'notification-locale' } });
      this.logger.log(LogLevel.ERROR, 'Could not save the notification locale of the user', {
        error: error instanceof Error ? error.message : String(error),
        module: 'UserService',
        userId,
      });
    }

    return this.findMe(userId);
  }
}
