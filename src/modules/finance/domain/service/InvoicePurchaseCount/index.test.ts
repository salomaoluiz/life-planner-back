import TransactionEntityFixture from '@finance/domain/entity/mocks/TransactionEntity.fixture';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { countPurchases } from '@finance/domain/service/InvoicePurchaseCount';

function row(id: string, splitId: null | string = null) {
  return Object.assign(
    new TransactionEntityFixture()
      .withCard('card-1', '2026-10')
      .withType(TransactionType.EXPENSE)
      .build(),
    { id, splitId },
  );
}

it('SHOULD count a 5-part split once next to 3 plain purchases', () => {
  const rows = [
    row('a'),
    row('b'),
    row('c'),
    ...['p1', 'p2', 'p3', 'p4', 'p5'].map((id) => row(id, 'split-1')),
  ];

  expect(countPurchases(rows)).toBe(4);
});

it('SHOULD ignore credits and projected rows', () => {
  const credit = new TransactionEntityFixture()
    .withCredit(SystemCategoryKey.CARD_REFUND, 'card-1', '2026-10')
    .build();
  const projected = Object.assign(row('x'), { projected: true });

  expect(countPurchases([row('a'), credit, projected])).toBe(1);
});
