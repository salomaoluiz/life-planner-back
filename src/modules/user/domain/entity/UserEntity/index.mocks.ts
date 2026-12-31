import { faker } from '@faker-js/faker';

import UserEntity from './';

// region Mocks

const paramsMock: UserEntity = {
  email: 'test@gmail.com',
  id: faker.string.uuid(),
  language: 'pt-BR',
  name: faker.person.firstName(),
  passwordHash: faker.string.alphanumeric(20),
  // Optional properties
  photoUrl: faker.internet.url(),
};

const mandatoryParamsMock: UserEntity = {
  email: paramsMock.email,
  id: paramsMock.id,
  language: null,
  name: paramsMock.name,
  passwordHash: paramsMock.passwordHash,
};

// endregion Mocks

// region Spies

// endregion Spies

function setup(params = paramsMock) {
  return new UserEntity(params);
}

const mocks = {
  mandatoryParams: mandatoryParamsMock,
  params: paramsMock,
};

const spies = {};

export { mocks, setup, spies };
