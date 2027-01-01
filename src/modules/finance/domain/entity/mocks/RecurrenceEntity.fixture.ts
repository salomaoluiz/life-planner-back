import { faker } from '@faker-js/faker';

import RecurrenceEntity from '@finance/domain/entity/RecurrenceEntity';
import { RecurrenceStatus, RecurrenceUnit, TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

class RecurrenceEntityFixture {
  value = {} as RecurrenceEntity;

  constructor() {
    this.withDefault();
  }

  build() {
    const temp = { ...this.value };
    this.withDefault();
    return temp;
  }

  withCard(creditCardId: string) {
    this.value.accountId = null;
    this.value.account = null;
    this.value.creditCardId = creditCardId;
    this.value.creditCard = { color: '#112233', id: creditCardId, title: 'Card' };
    return this;
  }

  withDefault() {
    const accountId = faker.string.uuid();
    const categoryId = faker.string.uuid();

    this.value = {
      account: { icon: 'bank', id: accountId, name: faker.finance.accountName() },
      accountId,
      amountIn: null,
      category: {
        excludeFromTotals: false,
        icon: 'home',
        iconColor: '#2E7D32',
        id: categoryId,
        name: faker.commerce.department(),
        systemKey: null,
      },
      categoryId,
      createdAt: faker.date.past(),
      creditCard: null,
      creditCardId: null,
      currency: 'BRL' as const,
      description: faker.commerce.productName().slice(0, 100),
      endDate: null,
      firstNumber: 1,
      frequency: { interval: 1, unit: RecurrenceUnit.MONTH },
      id: faker.string.uuid(),
      lastGeneratedNumber: 1,
      nextOccurrenceDate: '2026-11-05',
      notes: null,
      occurrenceCount: null,
      owner: OwnerType.USER,
      ownerId: faker.string.uuid(),
      projected: false,
      routineEndedReason: null,
      routineId: null,
      routineManaged: false,
      routineTaskId: null,
      skippedNumbers: [],
      startDate: '2026-10-05',
      status: RecurrenceStatus.ACTIVE,
      tags: [],
      toAccount: null,
      toAccountId: null,
      toCurrency: null,
      tripId: null,
      type: TransactionType.EXPENSE,
      updatedAt: faker.date.recent(),
      value: faker.number.int({ max: 100_000, min: 1 }),
    };
    return this;
  }

  withFields(fields: Partial<RecurrenceEntity>) {
    this.value = { ...this.value, ...fields };
    return this;
  }
}

export default RecurrenceEntityFixture;
