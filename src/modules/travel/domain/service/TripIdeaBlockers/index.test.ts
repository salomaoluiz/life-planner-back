import { TripIdeaBlockerKind } from '@travel/domain/enum';

import { buildIdeaBlockers, IDEA_BLOCKER_ORDER } from './index';

describe('buildIdeaBlockers', () => {
  it('SHOULD keep only the kinds with a count above zero, in the stable order of the enum', () => {
    expect(
      buildIdeaBlockers({
        BUDGET: 1,
        CHECKLIST: 0,
        EXPENSES: 3,
        WALLETS: 2,
      }),
    ).toEqual({
      blockers: [
        { count: 3, kind: TripIdeaBlockerKind.EXPENSES },
        { count: 1, kind: TripIdeaBlockerKind.BUDGET },
        { count: 2, kind: TripIdeaBlockerKind.WALLETS },
      ],
      total: 6,
    });
  });

  it('SHOULD return no blockers AND total 0 when there is nothing', () => {
    expect(buildIdeaBlockers({})).toEqual({ blockers: [], total: 0 });
    expect(IDEA_BLOCKER_ORDER).toHaveLength(11);
  });
});
