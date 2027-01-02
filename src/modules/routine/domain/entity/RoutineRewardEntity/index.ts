// Spec 189: a reward the family agreed on; `archivedAt` set = deleted from the list (requests keep their snapshot).
export interface RoutineRewardEntity {
  archivedAt: Date | null;
  createdAt: Date;
  createdById: null | string;
  description: null | string;
  familyId: string;
  id: string;
  name: string;
  nameKey: string;
  points: number;
  position: number;
}
