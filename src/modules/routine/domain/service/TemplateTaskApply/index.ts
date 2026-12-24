import { RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { RoutineTaskWrite } from '@routine/domain/repository';
import { assertDates, assertWeight, nameKey } from '@routine/domain/service/RoutineRules';
import { parseTaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { parseTaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface TemplateTaskInput {
  frequency: Record<string, unknown>;
  name: string;
  notes?: null | string;
  time: Record<string, unknown>;
  weight?: number;
}

// Spec 184 FR 13/16: the single place that maps a template task to a task write (every task starts TODAY, no end date, no assignees, no
// rotation). `FAIL` refuses a repeated name, `SKIP` skips the names that exist (accent- and case-insensitive) or repeat inside the request.
export function applyTemplateTasks(input: {
  capacity?: { count: number; limit: number };
  duplicates: 'FAIL' | 'SKIP';
  existingNames: string[];
  ownerType: OwnerType;
  tasks: TemplateTaskInput[];
  today: string;
}): { skipped: string[]; writes: RoutineTaskWrite[] } {
  const { capacity, duplicates, existingNames, ownerType, tasks, today } = input;
  const taken = new Set(existingNames.map(nameKey));
  const skipped: string[] = [];
  const writes: RoutineTaskWrite[] = [];

  for (const task of tasks) {
    const name = task.name.trim();
    const frequency = parseTaskFrequency(task.frequency);
    const time = parseTaskTimeOfDay(task.time);

    assertDates(today, null, frequency.kind);

    // A personal routine ignores the weight; a family one validates it (1-5).
    const weight =
      ownerType === OwnerType.FAMILY ? assertWeight({ ownerType, weight: task.weight }) : undefined;
    const key = nameKey(name);

    if (taken.has(key)) {
      if (duplicates === 'FAIL') {
        throw new RoutineError(RoutineErrorCode.TASK_NAME_TAKEN, 'A task with this name exists');
      }

      skipped.push(name);
      continue;
    }

    taken.add(key);

    const notes = task.notes?.trim() ?? '';

    writes.push({
      assigneeIds: [],
      endDate: null,
      frequency,
      name,
      notes: notes === '' ? null : notes,
      startDate: today,
      time,
      ...(weight === undefined ? {} : { weight }),
    });
  }

  if (duplicates === 'SKIP' && writes.length === 0) {
    throw new RoutineError(RoutineErrorCode.ROUTINE_TEMPLATE_NOTHING_TO_ADD, 'Nothing to add');
  }

  if (capacity && capacity.count + writes.length > capacity.limit) {
    throw new RoutineError(RoutineErrorCode.TASK_LIMIT, 'Too many tasks', {
      adding: String(writes.length),
      count: String(capacity.count),
      limit: String(capacity.limit),
    });
  }

  return { skipped, writes };
}
