import { RoutineTemplateTaskEntity } from '@routine/domain/entity/RoutineTemplateEntity';
import {
  RecurrenceUnit,
  ROUTINE_TEMPLATE_GROUPS,
  RoutineDayPeriod,
  RoutineFrequencyKind,
  RoutineScheduleMode,
  RoutineTemplateGroup,
  RoutineTimeKind,
} from '@routine/domain/enum';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { TaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';

// Spec 184 FR 5-9: the app presets live in code (text only, no query). Changing one never touches the routines created from it.
export interface RoutinePreset {
  color: string;
  description: string;
  group: RoutineTemplateGroup;
  icon: string;
  key: string;
  name: string;
  tasks: RoutineTemplateTaskEntity[];
}

type Locale = 'en-US' | 'pt-BR';
interface PresetSource {
  color: string;
  description: Text;
  group: RoutineTemplateGroup;
  icon: string;
  key: string;
  name: Text;
  tasks: PresetTaskSource[];
}
interface PresetTaskSource {
  frequency: TaskFrequency;
  name: Text;
  time: TaskTimeOfDay;
  weight: number;
}
interface Text {
  'en-US': string;
  'pt-BR': string;
}

function day(): TaskFrequency {
  return { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY };
}
function exact(time: string): TaskTimeOfDay {
  return { kind: RoutineTimeKind.EXACT, time };
}
function month(interval = 1): TaskFrequency {
  return { interval, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.MONTH };
}
function period(value: RoutineDayPeriod): TaskTimeOfDay {
  return { kind: RoutineTimeKind.PERIOD, period: value };
}
function perWeek(timesPerWeek: number): TaskFrequency {
  return { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek };
}
function task(
  name: Text,
  frequency: TaskFrequency,
  time: TaskTimeOfDay,
  weight: number,
): PresetTaskSource {
  return { frequency, name, time, weight };
}
function text(en: string, pt: string): Text {
  return { 'en-US': en, 'pt-BR': pt };
}
function week(weekdays: number[], interval = 1): TaskFrequency {
  return { interval, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.WEEK, weekdays };
}
function year(): TaskFrequency {
  return { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.YEAR };
}

const ANY: TaskTimeOfDay = { kind: RoutineTimeKind.ANY };
const MORNING = period(RoutineDayPeriod.MORNING);
const AFTERNOON = period(RoutineDayPeriod.AFTERNOON);
const EVENING = period(RoutineDayPeriod.EVENING);

const GROUP_NAMES: Record<RoutineTemplateGroup, Text> = {
  [RoutineTemplateGroup.HEALTH]: text('Health', 'Saúde'),
  [RoutineTemplateGroup.HOME]: text('House', 'Casa'),
  [RoutineTemplateGroup.PET]: text('Pet', 'Pet'),
  [RoutineTemplateGroup.STUDY]: text('Study', 'Estudos'),
  [RoutineTemplateGroup.WORKOUT]: text('Workout', 'Treino'),
};

const PRESETS: PresetSource[] = [
  {
    color: '#0E6B4F',
    description: text('Cleaning spread across the week.', 'Faxina dividida ao longo da semana.'),
    group: RoutineTemplateGroup.HOME,
    icon: 'home',
    key: 'HOME_WEEKLY_CLEANING',
    name: text('Weekly cleaning', 'Limpeza da semana'),
    tasks: [
      task(text('Vacuum the house', 'Aspirar a casa'), week([1, 4]), ANY, 3),
      task(text('Clean the bathrooms', 'Limpar os banheiros'), week([6]), MORNING, 4),
      task(text('Mop the floor', 'Passar pano no chão'), week([3, 6]), ANY, 3),
      task(text('Dust the furniture', 'Tirar o pó dos móveis'), week([6]), MORNING, 2),
      task(text('Change the bed sheets', 'Trocar a roupa de cama'), week([6], 2), MORNING, 3),
      task(text('Clean the fridge', 'Limpar a geladeira'), month(), ANY, 3),
    ],
  },
  {
    color: '#0E6B4F',
    description: text(
      'The basics to keep the kitchen tidy.',
      'O básico para a cozinha ficar em ordem.',
    ),
    group: RoutineTemplateGroup.HOME,
    icon: 'silverware-fork-knife',
    key: 'HOME_KITCHEN',
    name: text('Everyday kitchen', 'Cozinha do dia a dia'),
    tasks: [
      task(text('Do the dishes', 'Lavar a louça'), day(), EVENING, 2),
      task(text('Clean the stove and sink', 'Limpar o fogão e a pia'), day(), EVENING, 2),
      task(text('Take out the trash', 'Tirar o lixo'), week([1, 3, 5]), EVENING, 1),
      task(text("Plan the week's meals", 'Planejar o cardápio da semana'), week([7]), ANY, 2),
      task(text('Do the grocery shopping', 'Fazer as compras'), week([6]), MORNING, 3),
    ],
  },
  {
    color: '#0E6B4F',
    description: text('Wash, dry and put away.', 'Lavar, secar e guardar.'),
    group: RoutineTemplateGroup.HOME,
    icon: 'tshirt-crew',
    key: 'HOME_LAUNDRY',
    name: text('Laundry', 'Roupas'),
    tasks: [
      task(text('Do the laundry', 'Lavar roupa'), week([2, 6]), MORNING, 2),
      task(text('Fold and put away clothes', 'Dobrar e guardar a roupa'), week([2, 6]), EVENING, 2),
      task(text('Iron clothes', 'Passar roupa'), week([7]), AFTERNOON, 3),
      task(text('Wash the towels', 'Lavar as toalhas'), week([7]), MORNING, 2),
    ],
  },
  {
    color: '#B45309',
    description: text("Food, walks and the dog's health.", 'Comida, passeios e saúde do cachorro.'),
    group: RoutineTemplateGroup.PET,
    icon: 'dog',
    key: 'PET_DOG',
    name: text('Dog care', 'Cuidados do cachorro'),
    tasks: [
      task(text('Feed (morning)', 'Dar comida (manhã)'), day(), MORNING, 1),
      task(text('Feed (evening)', 'Dar comida (noite)'), day(), EVENING, 1),
      task(text('Walk (morning)', 'Passear (manhã)'), day(), MORNING, 2),
      task(text('Walk (evening)', 'Passear (noite)'), day(), EVENING, 2),
      task(text('Change the water', 'Trocar a água'), day(), ANY, 1),
      task(text('Give a bath', 'Dar banho'), week([6], 2), ANY, 3),
      task(text('Flea treatment', 'Antipulgas'), month(), ANY, 1),
      task(text('Yearly vaccine', 'Vacina anual'), year(), ANY, 2),
    ],
  },
  {
    color: '#B45309',
    description: text(
      "Food, litter box and the cat's health.",
      'Comida, caixa de areia e saúde do gato.',
    ),
    group: RoutineTemplateGroup.PET,
    icon: 'cat',
    key: 'PET_CAT',
    name: text('Cat care', 'Cuidados do gato'),
    tasks: [
      task(text('Feed (morning)', 'Dar comida (manhã)'), day(), MORNING, 1),
      task(text('Feed (evening)', 'Dar comida (noite)'), day(), EVENING, 1),
      task(text('Clean the litter box', 'Limpar a caixa de areia'), day(), EVENING, 2),
      task(text('Change the water', 'Trocar a água'), day(), ANY, 1),
      task(text('Brush the fur', 'Escovar o pelo'), perWeek(2), ANY, 1),
      task(text('Yearly vaccine', 'Vacina anual'), year(), ANY, 2),
    ],
  },
  {
    color: '#4F5BD5',
    description: text('Strength, cardio and stretching.', 'Força, cardio e alongamento.'),
    group: RoutineTemplateGroup.WORKOUT,
    icon: 'dumbbell',
    key: 'WORKOUT_THREE_TIMES',
    name: text('Workout 3 times a week', 'Treino 3 vezes por semana'),
    tasks: [
      task(text('Strength training', 'Treino de força'), perWeek(3), ANY, 2),
      task(text('Cardio', 'Cardio'), perWeek(2), ANY, 2),
      task(text('Stretching', 'Alongamento'), day(), MORNING, 2),
    ],
  },
  {
    color: '#4F5BD5',
    description: text(
      'Walk on weekdays and a long one at the weekend.',
      'Caminhar nos dias úteis e uma longa no fim de semana.',
    ),
    group: RoutineTemplateGroup.WORKOUT,
    icon: 'run',
    key: 'WORKOUT_WALK',
    name: text('Walking', 'Caminhada'),
    tasks: [
      task(text('Walk 30 minutes', 'Caminhar 30 minutos'), week([1, 2, 3, 4, 5]), MORNING, 2),
      task(text('Long walk', 'Caminhada longa'), week([6]), MORNING, 2),
    ],
  },
  {
    color: '#B42318',
    description: text('Medicine on time.', 'Remédios na hora certa.'),
    group: RoutineTemplateGroup.HEALTH,
    icon: 'pill',
    key: 'HEALTH_DAILY_MEDICINE',
    name: text('Daily medicine', 'Remédio diário'),
    tasks: [
      task(text('Take the morning medicine', 'Tomar o remédio da manhã'), day(), exact('08:00'), 1),
      task(text('Take the evening medicine', 'Tomar o remédio da noite'), day(), exact('20:00'), 1),
      task(
        text('Check if the medicine is running out', 'Conferir se o remédio está acabando'),
        week([7]),
        ANY,
        1,
      ),
    ],
  },
  {
    color: '#B42318',
    description: text(
      'Remember to book routine appointments.',
      'Lembrar de marcar as consultas de rotina.',
    ),
    group: RoutineTemplateGroup.HEALTH,
    icon: 'stethoscope',
    key: 'HEALTH_CHECKUPS',
    name: text('Check-ups and exams', 'Consultas e exames'),
    tasks: [
      task(text('Yearly check-up', 'Check-up anual'), year(), ANY, 2),
      task(text('Dentist', 'Dentista'), month(6), ANY, 2),
      task(text('Blood tests', 'Exames de sangue'), year(), ANY, 2),
      task(text('Eye doctor', 'Oftalmologista'), year(), ANY, 2),
    ],
  },
  {
    color: '#0B6E8A',
    description: text(
      'Study on weekdays, review on Saturday.',
      'Estudo nos dias úteis e revisão no sábado.',
    ),
    group: RoutineTemplateGroup.STUDY,
    icon: 'school',
    key: 'STUDY_DAILY',
    name: text('Daily study', 'Estudo diário'),
    tasks: [
      task(text('Study for 1 hour', 'Estudar 1 hora'), week([1, 2, 3, 4, 5]), EVENING, 2),
      task(text('Do exercises', 'Fazer exercícios'), perWeek(3), ANY, 2),
      task(text('Review the week', 'Revisar a semana'), week([6]), MORNING, 2),
    ],
  },
  {
    color: '#0B6E8A',
    description: text('Read a little every day.', 'Ler um pouco todo dia.'),
    group: RoutineTemplateGroup.STUDY,
    icon: 'book-open-variant',
    key: 'STUDY_READING',
    name: text('Reading', 'Leitura'),
    tasks: [
      task(text('Read 20 pages', 'Ler 20 páginas'), day(), EVENING, 1),
      task(text('Write notes on what you read', 'Anotar o que leu'), week([7]), ANY, 1),
    ],
  },
];

export const PRESET_KEYS: string[] = PRESETS.map((preset) => preset.key);

export function findPreset(key: string, locale?: string): RoutinePreset | undefined {
  const source = PRESETS.find((preset) => preset.key === key);

  return source ? toPreset(source, resolveLocale(locale)) : undefined;
}
export function routinePresets(locale?: string): {
  groups: { key: RoutineTemplateGroup; name: string }[];
  presets: RoutinePreset[];
} {
  const resolved = resolveLocale(locale);

  return {
    groups: ROUTINE_TEMPLATE_GROUPS.map((key) => ({
      key,
      name: GROUP_NAMES[key][resolved],
    })),
    presets: PRESETS.map((source) => toPreset(source, resolved)),
  };
}

function resolveLocale(locale?: string): Locale {
  return locale === 'pt-BR' ? 'pt-BR' : 'en-US';
}
function toPreset(source: PresetSource, locale: Locale): RoutinePreset {
  return {
    color: source.color,
    description: source.description[locale],
    group: source.group,
    icon: source.icon,
    key: source.key,
    name: source.name[locale],
    tasks: source.tasks.map((entry, position) => ({
      frequency: entry.frequency,
      maintenance: null,
      name: entry.name[locale],
      notes: null,
      position,
      room: null,
      scheduleMode: RoutineScheduleMode.CALENDAR,
      time: entry.time,
      weight: entry.weight,
    })),
  };
}
