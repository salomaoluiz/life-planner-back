import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// An active task with the routine fields the day list needs (the repository leaves archived ones out).
export interface DayRoutine {
  archived: boolean;
  color: string;
  icon: string;
  id: string;
  name: string;
  ownerId: string;
  ownerType: OwnerType;
}
export type DayTask = { routine: DayRoutine } & RoutineTaskEntity;
