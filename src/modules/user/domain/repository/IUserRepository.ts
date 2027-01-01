import UserEntity from '@user/domain/entity/UserEntity';
import { UserLanguage } from '@user/domain/enum';

export type IUserRepository = {
  createUser(params: UserEntity): Promise<{ id: string }>;
  deleteUser(id: string): Promise<void>;
  existsById(id: string): Promise<boolean>;
  getUserByEmail(email: string): Promise<undefined | UserEntity>;
  getUserById(id: string): Promise<undefined | UserEntity>;
  getUsersByIds(ids: string[]): Promise<UserEntity[]>;
  updateLanguage(id: string, language: UserLanguage): Promise<UserEntity>;
  updateUser(params: UserEntity): Promise<UserEntity>;
};
