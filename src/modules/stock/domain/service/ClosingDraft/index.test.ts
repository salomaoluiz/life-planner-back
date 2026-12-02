import { ClosingDraft, draftStepPosition, reconcileDraft } from './index';

const draft: ClosingDraft = {
  rows: { a: { unitPriceCents: 100 }, gone: { unitPriceCents: 5 } },
  step: 'PRICES',
  version: 1,
};

describe('reconcileDraft', () => {
  it('SHOULD drop rows that left the cart AND count the new ones', () => {
    const result = reconcileDraft(draft, ['a', 'new']);

    expect(result.draft.rows).toEqual({ a: { unitPriceCents: 100 } });
    expect(result).toMatchObject({ added: 1, removed: 1 });
  });

  it('SHOULD keep the draft untouched WHEN nothing changed AND handle a draft without rows', () => {
    expect(reconcileDraft(draft, ['a', 'gone'])).toMatchObject({ added: 0, removed: 0 });
    expect(reconcileDraft({ step: 'PAYMENT', version: 1 }, ['x'])).toEqual({
      added: 1,
      draft: { step: 'PAYMENT', version: 1 },
      removed: 0,
    });
  });
});

describe('draftStepPosition', () => {
  it('SHOULD number the steps from 1 of 4', () => {
    expect(draftStepPosition('EXPIRATIONS')).toEqual({ stepCount: 4, stepIndex: 3 });
  });
});
