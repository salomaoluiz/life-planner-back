import { faker } from '@faker-js/faker';

import ApiTokenEntity from '@api-token/domain/entity/ApiTokenEntity';
import { ApiTokenScope } from '@api-token/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

class ApiTokenEntityFixture {
  value = {} as ApiTokenEntity;

  constructor() {
    this.withDefault();
  }

  build() {
    const temp = { ...this.value };
    this.withDefault();
    return temp;
  }

  withDefault() {
    this.value = new ApiTokenEntity({
      createdAt: faker.date.recent(),
      id: faker.string.uuid(),
      name: faker.commerce.productName().slice(0, 60),
      owner: OwnerType.USER,
      ownerId: faker.string.uuid(),
      prefix: faker.string.alphanumeric(4),
      scope: ApiTokenScope.FINANCE_INBOX_CREATE,
      tokenHash: faker.string.hexadecimal({ length: 64, prefix: '' }),
      userId: faker.string.uuid(),
    });
    return this;
  }

  withRevokedAt(revokedAt: Date) {
    this.value = new ApiTokenEntity({ ...this.value, revokedAt });
    return this;
  }
}

export default ApiTokenEntityFixture;
