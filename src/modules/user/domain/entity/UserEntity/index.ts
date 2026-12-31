import { uuidV4 } from '@shared/infra/uuid';
import { UserLanguage } from '@user/domain/enum';

interface IUserProfileEntity {
  email: string;
  id?: string;
  language?: null | UserLanguage;
  name: string;
  passwordHash: string;
  // Optional fields
  photoUrl?: string;
}

class UserEntity {
  email: string;
  id: string;
  language: null | UserLanguage;
  name: string;
  passwordHash: string;
  // Optional fields
  photoUrl?: string;

  constructor(props: IUserProfileEntity) {
    this.id = props.id ?? uuidV4();
    this.name = props.name;
    this.language = props.language ?? null;
    this.email = props.email;
    this.passwordHash = props.passwordHash;
    // Optional fields
    this.photoUrl = props.photoUrl;
  }
}

export default UserEntity;
