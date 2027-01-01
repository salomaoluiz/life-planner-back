import { faker } from '@faker-js/faker';

import UserEntity from '@user/domain/entity/UserEntity';
import { UserLanguage } from '@user/domain/enum';

class UserEntityFixture {
  value = {} as UserEntity;

  constructor() {
    this.withDefault();
  }

  build() {
    const temp = { ...this.value };
    this.withDefault();
    return temp;
  }

  withDefault() {
    this.value = {
      email: faker.internet.email(),
      id: faker.string.uuid(),
      language: null,
      name: faker.person.fullName(),
      passwordHash: faker.string.alpha(20),
      // Optional Fields
      photoUrl: undefined,
    };
    return this;
  }

  // Builder methods

  withEmail(email: string) {
    this.value.email = email;
    return this;
  }

  withId(id: string) {
    this.value.id = id;
    return this;
  }

  withLanguage(language: UserLanguage = 'pt-BR') {
    this.value.language = language;
    return this;
  }

  withName(name: string) {
    this.value.name = name;
    return this;
  }

  withPasswordHash(passwordHash: string) {
    this.value.passwordHash = passwordHash;
    return this;
  }

  // Optional Fields

  withPhotoUrl(photoUrl: string = faker.image.personPortrait()) {
    this.value.photoUrl = photoUrl;
    return this;
  }
}

export default UserEntityFixture;
