import { faker } from '@faker-js/faker';

import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

class FinanceInboxItemEntityFixture {
  value = {} as FinanceInboxItemEntity;

  constructor() {
    this.withDefault();
  }

  build() {
    const temp = { ...this.value };
    this.withDefault();
    return temp;
  }

  withAmount(amount: number) {
    this.value.amount = amount;
    return this;
  }

  withDefault() {
    const now = faker.date.recent();

    this.value = new FinanceInboxItemEntity({
      amount: 1234,
      createdAt: now,
      date: '2026-12-16',
      description: faker.commerce.productName().slice(0, 100),
      id: faker.string.uuid(),
      kind: FinanceInboxKind.EXPENSE,
      owner: OwnerType.USER,
      ownerId: faker.string.uuid(),
      source: FinanceInboxSource.API,
      status: FinanceInboxStatus.OPEN,
      updatedAt: now,
    });
    return this;
  }

  withKind(kind: FinanceInboxKind) {
    this.value.kind = kind;
    return this;
  }

  withMonth(month: string) {
    this.value.month = month;
    return this;
  }

  withSource(source: FinanceInboxSource) {
    this.value = new FinanceInboxItemEntity({ ...this.value, source });
    return this;
  }

  withStatus(status: FinanceInboxStatus) {
    this.value.status = status;
    return this;
  }
}

export default FinanceInboxItemEntityFixture;
