import { TripSettlementFinanceMode as Mode } from '@travel/domain/enum';
import { planRowSteps, RowStep } from '@travel/domain/service/SettlementRowPlan';

describe('SettlementRowPlan', () => {
  it.each([
    [Mode.NONE, Mode.NONE, false, []],
    [Mode.NONE, Mode.CREATE, false, [RowStep.CREATE_ROW]],
    [Mode.NONE, Mode.LINK, false, [RowStep.LINK_ROW]],
    [Mode.CREATE, Mode.CREATE, false, [RowStep.UPDATE_ROW]],
    [Mode.CREATE, Mode.NONE, false, [RowStep.DELETE_ROW]],
    [Mode.CREATE, Mode.LINK, false, [RowStep.DELETE_ROW, RowStep.LINK_ROW]],
    [Mode.LINK, Mode.LINK, true, []],
    [Mode.LINK, Mode.LINK, false, [RowStep.RELEASE_ROW, RowStep.LINK_ROW]],
    [Mode.LINK, Mode.NONE, false, [RowStep.RELEASE_ROW]],
    [Mode.LINK, Mode.CREATE, false, [RowStep.RELEASE_ROW, RowStep.CREATE_ROW]],
  ])('from %s to %s (same row %s)', (from, to, sameLinkedRow, expected) => {
    expect(planRowSteps({ from, sameLinkedRow, to })).toEqual(expected);
  });
});
