import { RoutineFrequencyKind, RoutineTemplateGroup, RoutineTimeKind } from '@routine/domain/enum';
import { ROOM_PRESET_KEYS } from '@routine/domain/service/RoomPresets';
import {
  assertTemplateName,
  assertTemplateTasks,
} from '@routine/domain/service/RoutineTemplateRules';

import { findPreset, PRESET_KEYS, routinePresets } from './index';

const COUNTS: Record<string, number> = {
  HEALTH_CHECKUPS: 4,
  HEALTH_DAILY_MEDICINE: 4,
  HOME_KITCHEN: 5,
  HOME_LAUNDRY: 4,
  HOME_MAINTENANCE: 6,
  HOME_WEEKLY_CLEANING: 6,
  PET_CAT: 6,
  PET_DOG: 8,
  STUDY_DAILY: 4,
  STUDY_READING: 2,
  WORKOUT_THREE_TIMES: 3,
  WORKOUT_WALK: 2,
};

describe('RoutineTemplatePresets', () => {
  it('SHOULD list the 5 groups in order in both locales', () => {
    expect(routinePresets('pt-BR').groups.map((group) => group.name)).toEqual([
      'Casa',
      'Pet',
      'Treino',
      'Saúde',
      'Estudos',
    ]);
    expect(routinePresets('en-US').groups).toEqual([
      { key: RoutineTemplateGroup.HOME, name: 'House' },
      { key: RoutineTemplateGroup.PET, name: 'Pet' },
      { key: RoutineTemplateGroup.WORKOUT, name: 'Workout' },
      { key: RoutineTemplateGroup.HEALTH, name: 'Health' },
      { key: RoutineTemplateGroup.STUDY, name: 'Study' },
    ]);
  });

  it('SHOULD have the 12 presets with their task counts', () => {
    const { presets } = routinePresets();

    expect(presets.map((preset) => preset.key)).toEqual(PRESET_KEYS);
    expect(Object.fromEntries(presets.map((preset) => [preset.key, preset.tasks.length]))).toEqual(
      COUNTS,
    );
    expect(PRESET_KEYS).toHaveLength(12);
  });

  it('SHOULD match the spot checks of the table', () => {
    const dog = findPreset('PET_DOG', 'pt-BR');
    const walk = dog?.tasks[2];

    expect(walk).toMatchObject({
      frequency: { interval: 1, kind: 'INTERVAL', unit: 'DAY' },
      name: 'Passear (manhã)',
      time: { kind: 'PERIOD', period: 'MORNING' },
      weight: 2,
    });
    expect(findPreset('HEALTH_DAILY_MEDICINE')?.tasks[0]).toMatchObject({
      time: { kind: RoutineTimeKind.EXACT, time: '08:00' },
      weight: 1,
    });
    expect(
      findPreset('PET_CAT')?.tasks.find((entry) => entry.name === 'Brush the fur')?.frequency,
    ).toEqual({ kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 2 });
    expect(findPreset('HEALTH_CHECKUPS')?.tasks[1]).toMatchObject({
      frequency: { interval: 6, unit: 'MONTH' },
      name: 'Dentist',
    });
    expect(findPreset('HOME_WEEKLY_CLEANING')?.tasks[5]).toMatchObject({
      frequency: { interval: 1, unit: 'MONTH' },
      name: 'Clean the fridge',
    });
    expect(findPreset('NOPE')).toBeUndefined();
  });

  it.each(['en-US', 'pt-BR'])('SHOULD pass the template rules in %s', (locale) => {
    for (const preset of routinePresets(locale).presets) {
      expect(assertTemplateName(preset.name)).toBe(preset.name);
      expect(assertTemplateName(preset.description === '' ? 'x' : preset.name)).toBeTruthy();
      expect(() =>
        assertTemplateTasks(
          preset.tasks.map((entry) => ({
            ...entry,
            goal: entry.goal
              ? {
                  amount: entry.goal.amountCents / 100,
                  step: entry.goal.stepCents / 100,
                  unit: entry.goal.unit,
                }
              : null,
            room: entry.room?.name,
          })),
        ),
      ).not.toThrow();
      expect(preset.tasks.every((entry) => entry.notes === null)).toBe(true);
      expect(preset.color).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it.each([
    ['en-US', 'Drink water', 'Read'],
    ['pt-BR', 'Beber água', 'Ler'],
  ])('SHOULD carry the goal presets in %s', (locale, water, read) => {
    const { presets } = routinePresets(locale);
    const waterTask = presets
      .find((preset) => preset.key === 'HEALTH_DAILY_MEDICINE')
      ?.tasks.find((entry) => entry.name === water);
    const readTask = presets
      .find((preset) => preset.key === 'STUDY_DAILY')
      ?.tasks.find((entry) => entry.name === read);

    expect(waterTask?.goal).toEqual({
      amountCents: 800,
      stepCents: 100,
      unit: 'GLASSES',
      unitLabel: null,
    });
    expect(readTask).toMatchObject({
      goal: { amountCents: 2000, stepCents: 500, unit: 'PAGES' },
      time: { kind: 'PERIOD', period: 'EVENING' },
    });
  });

  it('SHOULD keep keys, frequencies, times and weights equal across locales and fall back to en-US', () => {
    function strip(locale: string) {
      return routinePresets(locale).presets.map((preset) => ({
        color: preset.color,
        icon: preset.icon,
        key: preset.key,
        tasks: preset.tasks.map(({ frequency, maintenance, room, scheduleMode, time, weight }) => ({
          frequency,
          maintenance,
          room: room?.key ?? null,
          scheduleMode,
          time,
          weight,
        })),
      }));
    }

    expect(strip('pt-BR')).toEqual(strip('en-US'));
    expect(routinePresets('xx')).toEqual(routinePresets('en-US'));
    expect(routinePresets(undefined)).toEqual(routinePresets('en-US'));
  });

  it('SHOULD have 12 presets in 5 groups with 4 in HOME AND the new one after the laundry (spec 185)', () => {
    const { groups, presets } = routinePresets();

    expect(groups).toHaveLength(5);
    expect(presets.filter((preset) => preset.group === RoutineTemplateGroup.HOME)).toHaveLength(4);
    expect(PRESET_KEYS.indexOf('HOME_MAINTENANCE')).toBe(PRESET_KEYS.indexOf('HOME_LAUNDRY') + 1);
  });

  it('SHOULD define the six tasks of Home maintenance in both languages', () => {
    const pt = findPreset('HOME_MAINTENANCE', 'pt-BR');
    const en = findPreset('HOME_MAINTENANCE', 'en-US');

    expect(en).toMatchObject({ color: '#475467', icon: 'tools', name: 'Home maintenance' });
    expect(pt).toMatchObject({
      description: 'Cuidados que voltam a cada alguns meses.',
      name: 'Manutenção da casa',
    });
    expect(
      en?.tasks.map((entry) => [
        entry.name,
        entry.frequency,
        entry.room?.key ?? null,
        entry.weight,
        entry.scheduleMode,
        entry.maintenance,
        entry.time.kind,
      ]),
    ).toEqual(
      [
        ['Clean the air conditioner filter', 6, 'MONTH', 'LIVING_ROOM', 2],
        ['Change the water purifier refill', 6, 'MONTH', 'KITCHEN', 1],
        ['Clean the water tank', 6, 'MONTH', null, 4],
        ['Pest control', 1, 'YEAR', null, 3],
        ['Clean the gutters', 1, 'YEAR', 'YARD', 4],
        ['Check the fire extinguisher', 1, 'YEAR', 'GARAGE', 1],
      ].map(([name, interval, unit, room, weight]) => [
        name,
        { interval, kind: 'INTERVAL', unit },
        room,
        weight,
        'FROM_LAST_DONE',
        null,
        'ANY',
      ]),
    );
    expect(pt?.tasks[0].name).toBe('Limpar o filtro do ar-condicionado');
    expect(pt?.tasks[0].room).toEqual({ key: 'LIVING_ROOM', name: 'Sala' });
  });

  it('SHOULD set the rooms of FR 26 AND maintenance false outside HOME', () => {
    function rooms(key: string) {
      return Object.fromEntries(
        findPreset(key)?.tasks.map((entry) => [entry.name, entry.room?.key ?? null]) ?? [],
      );
    }

    expect(rooms('HOME_WEEKLY_CLEANING')).toMatchObject({
      'Change the bed sheets': 'BEDROOMS',
      'Clean the bathrooms': 'BATHROOM',
      'Clean the fridge': 'KITCHEN',
      'Dust the furniture': 'LIVING_ROOM',
      'Vacuum the house': null,
    });
    expect(Object.values(rooms('HOME_LAUNDRY')).every((room) => room === 'LAUNDRY')).toBe(true);
    expect(rooms('HOME_KITCHEN')).toMatchObject({
      'Clean the stove and sink': 'KITCHEN',
      'Do the dishes': 'KITCHEN',
      'Take out the trash': 'KITCHEN',
    });

    for (const preset of routinePresets().presets) {
      const expected = preset.group === RoutineTemplateGroup.HOME ? null : false;

      expect(preset.tasks.every((entry) => entry.maintenance === expected)).toBe(true);
    }
  });

  it('SHOULD only use room keys of RoomPresets', () => {
    const keys = new Set(ROOM_PRESET_KEYS as readonly string[]);

    for (const preset of routinePresets().presets) {
      for (const entry of preset.tasks) {
        expect(entry.room === null || keys.has(entry.room.key)).toBe(true);
      }
    }
  });
});
