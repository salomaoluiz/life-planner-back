import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { RoutineNoticeCollector } from './RoutineNoticeCollector';

const members = { execute: jest.fn() };
const summary = { execute: jest.fn() };
const setup = new RoutineNoticeCollector(members as never, summary as never);
const now = new Date('2026-12-24T13:00:00.000Z');
const request = {
  localDate: '2026-12-24',
  locales: { ana: 'pt-BR' as const, bia: 'en-US' as const },
  mode: 'summary' as const,
  now,
  ownerNames: {},
  owners: [],
  ownersByUser: {
    ana: [
      { owner: OwnerType.USER, ownerId: 'ana' },
      { owner: OwnerType.FAMILY, ownerId: 'family-1' },
    ],
    bia: [{ owner: OwnerType.USER, ownerId: 'bia' }],
  },
  timeZones: { ana: 'America/Sao_Paulo', bia: 'UTC' },
  userIds: ['ana', 'bia'],
};
const lines = {
  overdue: { count: 1, lastChance: true, more: 0, names: [{ lastChance: true, name: 'Lixo' }] },
  today: {
    count: 5,
    more: 2,
    names: [
      { name: 'Remédio', time: '08:00' },
      { name: 'Regar', time: '09:00' },
      { name: 'Varrer' },
    ],
    timed: 3,
  },
};

beforeEach(() => {
  jest.resetAllMocks();
  members.execute.mockResolvedValue(new Map([['family-1', ['ana', 'caio']]]));
  summary.execute.mockResolvedValue(new Map([['ana', lines]]));
});

describe('RoutineNoticeCollector', () => {
  it('SHOULD build the TODAY and OVERDUE items of the user with the counts, labels and times', async () => {
    const items = await setup.collect(request);

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      dueDate: '2026-12-24',
      module: 'ROUTINE',
      owner: 'USER',
      ownerId: 'ana',
      route: '/routines/today',
      snapshot: {
        count: 5,
        description: 'Hoje: 5 tarefas suas (3 com hora)',
        labels: ['Remédio 08:00', 'Regar 09:00', 'Varrer'],
        more: 2,
        routineEvent: 'DAY_TODAY',
        timed: 3,
      },
      sourceId: 'TODAY',
      state: 'DUE_TODAY',
      type: 'ROUTINE_DAY',
      userIds: ['ana'],
    });
    expect(items[1]).toMatchObject({
      snapshot: {
        count: 1,
        description: '1 atrasada',
        labels: ['Lixo'],
        labelsLate: [0],
        lastChance: true,
        routineEvent: 'DAY_OVERDUE',
      },
      sourceId: 'OVERDUE',
      state: 'OVERDUE',
    });
  });

  it('SHOULD read the summary of the page once with each user owners, members and time zone', async () => {
    await setup.collect(request);

    expect(members.execute).toHaveBeenCalledWith({ familyIds: ['family-1'] });
    expect(summary.execute).toHaveBeenCalledTimes(1);

    const call = summary.execute.mock.calls[0][0];

    expect(call.now).toBe(now);
    expect(call.users).toHaveLength(2);
    expect(call.users[0]).toMatchObject({ timeZone: 'America/Sao_Paulo', userId: 'ana' });
    expect(call.users[0].memberIdsByFamily).toEqual(new Map([['family-1', ['ana', 'caio']]]));
  });

  it('SHOULD write the line in the language of the user and leave a user without lines out', async () => {
    summary.execute.mockResolvedValue(
      new Map([
        ['ana', { overdue: null, today: lines.today }],
        ['bia', { overdue: null, today: { ...lines.today, count: 2, timed: 0 } }],
      ]),
    );

    const items = await setup.collect(request);

    expect(items.map((entry) => entry.snapshot.description)).toEqual([
      'Hoje: 5 tarefas suas (3 com hora)',
      'Today: 2 of your tasks',
    ]);

    summary.execute.mockResolvedValue(new Map([['ana', { overdue: null, today: null }]]));
    await expect(setup.collect(request)).resolves.toEqual([]);
  });

  it('SHOULD return nothing in urgent mode or without users', async () => {
    await expect(setup.collect({ ...request, mode: 'urgent' })).resolves.toEqual([]);
    await expect(setup.collect({ ...request, userIds: [] })).resolves.toEqual([]);
    await expect(setup.collect({ ...request, ownersByUser: {} })).resolves.toEqual([]);
    expect(summary.execute).not.toHaveBeenCalled();
  });

  it('SHOULD fall back to the default zone, language and a fresh instant when the tick sent none', async () => {
    await setup.collect({
      ...request,
      locales: undefined,
      now: undefined,
      timeZones: undefined,
      userIds: ['ana'],
    });

    const call = summary.execute.mock.calls[0][0];

    expect(call.users[0].timeZone).toBe('America/Sao_Paulo');
    expect(call.now).toBeInstanceOf(Date);
  });

  it('SHOULD default the owners, users, family members and language when the request omits them', async () => {
    await expect(
      setup.collect({ ...request, ownersByUser: undefined, userIds: undefined }),
    ).resolves.toEqual([]);

    members.execute.mockResolvedValue(new Map());
    await setup.collect({ ...request, locales: undefined, userIds: ['ana'] });

    const call = summary.execute.mock.calls[0][0];

    expect(call.users[0].memberIdsByFamily).toEqual(new Map([['family-1', []]]));
  });

  it('SHOULD leave the last chance marks out of an overdue line without one', async () => {
    summary.execute.mockResolvedValue(
      new Map([
        [
          'ana',
          {
            overdue: { count: 1, lastChance: false, more: 0, names: [{ name: 'Lixo' }] },
            today: null,
          },
        ],
      ]),
    );

    const [item] = await setup.collect({ ...request, userIds: ['ana'] });

    expect(item.snapshot.labelsLate).toEqual([]);
    expect(item.snapshot.lastChance).toBeUndefined();
  });
});

describe('RoutineNoticeCollector habits line (spec 191)', () => {
  const habits = {
    count: 4,
    more: 1,
    names: [
      { goal: 8, name: 'Beber água', unit: 'GLASSES' },
      { goal: 20, name: 'Ler', unit: 'PAGES' },
      { goal: 2.5, name: 'Correr', unit: 'KM' },
    ],
  };

  it('SHOULD add the second line "Hábitos: A 8 copos, B ..., C ... +1" only with goal tasks due today', async () => {
    summary.execute.mockResolvedValue(new Map([['ana', { ...lines, habits }]]));

    const items = await setup.collect(request);
    const line = items.find((entry) => entry.sourceId === 'HABITS');

    expect(items).toHaveLength(3);
    expect(line).toMatchObject({
      snapshot: {
        count: 4,
        description: 'Hábitos: Beber água 8 copos, Ler 20 páginas, Correr 2,5 km +1',
        labels: ['Beber água 8 copos', 'Ler 20 páginas', 'Correr 2,5 km'],
        more: 1,
        routineEvent: 'DAY_HABITS',
      },
      state: 'DUE_TODAY',
      type: 'ROUTINE_DAY',
    });
  });

  it('SHOULD add no habits line without goal tasks', async () => {
    summary.execute.mockResolvedValue(new Map([['ana', { ...lines, habits: null }]]));

    expect((await setup.collect(request)).some((entry) => entry.sourceId === 'HABITS')).toBe(false);
  });
});
