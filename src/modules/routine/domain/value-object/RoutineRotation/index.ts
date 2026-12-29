import { RoutineRotationUnit } from '@routine/domain/enum';

// Spec 175: only the rotation is stored (unit, ordered members, anchor date and position); the turn of a date is computed.
export interface RoutineRotation {
  anchorDate: string;
  anchorPosition: number;
  memberIds: string[];
  unit: RoutineRotationUnit;
}
