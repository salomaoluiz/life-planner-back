import { mocks, setup } from './index.mocks';

describe('ComputeCardInvoicesUseCase', () => {
  it('SHOULD return no data WITHOUT querying WHEN there are no cards', async () => {
    expect(await setup.execute({ cards: [], today: '2026-10-15' })).toEqual([]);
    expect(mocks.transactionRepository.findInvoiceTotals).not.toHaveBeenCalled();
  });

  it('SHOULD use one sum query AND one payments query, split per card', async () => {
    const [data] = await setup.execute({ cards: [mocks.card], today: '2026-10-15' });

    expect(mocks.transactionRepository.findInvoiceTotals).toHaveBeenCalledTimes(1);
    expect(mocks.paymentRepository.findByCardIds).toHaveBeenCalledTimes(1);
    expect(data.totals).toHaveLength(2);
    expect(data.payments[0].referenceMonth).toBe('2026-09');
    expect(data.invoices.used).toBe(45000);
    expect(data.invoices.openInvoice.amount).toBe(45000);
  });

  it('SHOULD leave the settled prefix out of the totals WHEN fromMonth is given', async () => {
    const [data] = await setup.execute({
      cards: [mocks.card],
      fromMonth: '2026-10',
      today: '2026-10-15',
    });

    expect(data.totals.map((total) => total.invoiceMonth)).toEqual(['2026-10']);
    expect(data.invoices.used).toBe(45000);
  });

  it('SHOULD reject an invalid today', async () => {
    await expect(setup.execute({ cards: [mocks.card], today: 'x' })).rejects.toThrow();
  });

  describe('open inbox items (spec 166 FR 9)', () => {
    function inboxItem(patch: Record<string, unknown>) {
      return {
        amount: 5000,
        creditCardId: mocks.card.id,
        date: '2026-10-10',
        id: 'item-1',
        kind: 'EXPENSE',
        ...patch,
      } as never;
    }

    it('SHOULD fold a card item into the projected side of its invoice AND keep amount, net and amountDue (AC 4)', async () => {
      const [data] = await setup.execute({
        cards: [mocks.card],
        inbox: [inboxItem({})],
        today: '2026-10-15',
      });
      const open = data.invoices.openInvoice;

      expect(open).toMatchObject({
        amount: 45000,
        amountDue: 45000,
        inboxAmount: 5000,
        inboxCount: 1,
        projectedAmount: 5000,
        projectedCount: 1,
        projectedTotal: 50000,
      });
      expect(data.invoices.projectedUsed).toBe(5000);
      expect(data.inboxItems?.get('2026-10')).toHaveLength(1);
    });

    it('SHOULD move an item whose invoice is already paid to the next open invoice', async () => {
      const [data] = await setup.execute({
        cards: [mocks.card],
        inbox: [inboxItem({ date: '2026-09-20' })],
        today: '2026-10-15',
      });

      expect(data.inboxItems?.get('2026-10')).toHaveLength(1);
      expect(data.inboxItems?.has('2026-09')).toBe(false);
    });

    it('SHOULD ignore account items, other cards, income items AND a non-BRL card', async () => {
      const [data] = await setup.execute({
        cards: [mocks.card],
        inbox: [
          inboxItem({ creditCardId: null }),
          inboxItem({ creditCardId: 'other-card' }),
          inboxItem({ kind: 'INCOME' }),
        ],
        today: '2026-10-15',
      });

      expect(data.invoices.projectedUsed).toBe(0);
      expect(data.inboxItems?.size).toBe(0);

      const [usd] = await setup.execute({
        cards: [{ ...mocks.card, currency: 'USD' } as never],
        inbox: [inboxItem({})],
        today: '2026-10-15',
      });

      expect(usd.inboxItems?.size).toBe(0);
    });

    it('SHOULD show an invoice that exists only because of items', async () => {
      const [data] = await setup.execute({
        cards: [mocks.card],
        inbox: [inboxItem({ date: '2026-12-05' })],
        today: '2026-10-15',
      });

      expect(data.totals.find((total) => total.invoiceMonth === '2026-12')).toMatchObject({
        amount: 0,
        inboxAmount: 5000,
        projectedCount: 1,
      });
    });
  });
});
