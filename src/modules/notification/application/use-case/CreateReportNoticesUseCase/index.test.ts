import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { defaultPreferences } from '@notification/domain/entity/NotificationPreferences';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup } from './index.mocks';

function report(kind: 'MONTH' | 'WEEK', start: string, end: string): NotificationItemInput {
  return {
    dueDate: '2027-02-01',
    module: 'ROUTINE',
    owner: OwnerType.FAMILY,
    ownerId: 'family-1',
    route: `/routines/summary?kind=${kind}&start=${start}&owner=family-1`,
    snapshot: {
      description: 'x',
      done: 34,
      mine: 100,
      missed: 5,
      ownerName: 'Silva family',
      periodEnd: end,
      periodStart: start,
      reportKind: kind,
      reportRate: 87,
      routineEvent: 'REPORT',
    },
    sourceId: `family-1:${kind}:${start}`,
    state: 'DUE_TODAY',
    type: 'ROUTINE_REPORT',
    userIds: ['user-1'],
  };
}

const preferences = { ...defaultPreferences('user-1'), locale: 'en-US' as const };
const now = new Date('2027-02-01T12:00:00Z');

describe('CreateReportNoticesUseCase (spec 183)', () => {
  it('SHOULD create one SUMMARY notice per item, pushed at once AND without the summary flag', async () => {
    const created = await setup.execute({
      items: [
        report('WEEK', '2027-01-25', '2027-01-31'),
        report('MONTH', '2027-01-01', '2027-01-31'),
      ],
      now,
      preferences,
    });

    expect(created).toBe(2);
    expect(mocks.notificationRepository.create).toHaveBeenCalledTimes(2);
    expect(mocks.notificationRepository.create.mock.calls[0][0]).toMatchObject({
      body: 'Silva family: 87% (34 done, 5 missed). You: 100%.',
      kind: 'SUMMARY',
      localDate: '2027-02-01',
      pushAt: now,
      title: 'Routines: week of Jan 25–31',
      userId: 'user-1',
    });
    expect(mocks.notificationRepository.create.mock.calls[1][0].title).toBe('Routines: January');
    expect(mocks.notificationRepository.create.mock.calls[0][1]).toBe(false);
  });

  it('SHOULD create nothing for an existing dedupe key AND for an empty list', async () => {
    mocks.notificationRepository.findExistingKeys.mockResolvedValue(
      new Set(['ROUTINE_REPORT:family-1:WEEK:2027-01-25:2027-02-01']),
    );

    expect(
      await setup.execute({
        items: [report('WEEK', '2027-01-25', '2027-01-31')],
        now,
        preferences,
      }),
    ).toBe(0);
    expect(await setup.execute({ items: [], now, preferences })).toBe(0);
    expect(mocks.notificationRepository.create).not.toHaveBeenCalled();
  });

  it('SHOULD create a repeated item once', async () => {
    const item = report('WEEK', '2027-01-25', '2027-01-31');

    expect(await setup.execute({ items: [item, item], now, preferences })).toBe(1);
  });
});
