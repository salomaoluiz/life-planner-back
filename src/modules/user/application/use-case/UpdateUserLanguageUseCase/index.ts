import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import {
  UpdateUserLanguageInput,
  UpdateUserLanguageOutput,
} from '@user/application/dto/UpdateUserLanguage';
import { IUserRepository } from '@user/domain/repository';

// Fix 14: the language is a property of the user. One write; the row is the only thing touched.
export class UpdateUserLanguageUseCase implements UseCaseWithParams<
  UpdateUserLanguageInput,
  UpdateUserLanguageOutput
> {
  constructor(@Inject('IUserRepository') private readonly userRepository: IUserRepository) {}

  async execute(params: UpdateUserLanguageInput): Promise<UpdateUserLanguageOutput> {
    const exists = await this.userRepository.existsById(params.id);

    if (!exists) {
      throw new NotFoundException();
    }

    const user = await this.userRepository.updateLanguage(params.id, params.language);

    return { id: user.id, language: user.language };
  }
}
