import { Prisma } from '@db/client';
import { RoutineSwapResolution } from '@routine/domain/enum';
import { OverrideWrite, SwapRequestPatch, SwapRequestWrite } from '@routine/domain/repository';

export interface IRoutineSwapDatasource {
  cancelOpenForMember(familyId: string, userId: string): Promise<number>;
  cancelOpenForRoutine(routineId: string, resolution: RoutineSwapResolution): Promise<number>;
  cancelOpenForTask(taskId: string, resolution: RoutineSwapResolution): Promise<number>;
  deleteDismissalsByUser(familyId: string, userId: string): Promise<number>;
  deleteOverridesByDates(taskId: string, dueDates: string[]): Promise<number>;
  deleteOverridesByUser(familyId: string, userId: string): Promise<number>;
  deleteResolvedBefore(cutoff: Date): Promise<number>;
  expireDueForFamilies(familyIds: string[], now: Date): Promise<number>;
  findOpenIds(ids: string[], now: Date): Promise<string[]>;
  findOverridesBetween(taskIds: string[], from: string, to: string): Promise<OverrideRow[]>;
  findRequest(id: string): Promise<null | RequestRow>;
  findRequestsForFamilies(input: {
    familyIds: string[];
    since: Date;
    userId: string;
  }): Promise<RequestWithDismissalsRow[]>;
  findTaskRefs(taskIds: string[]): Promise<TaskRefRow[]>;
  withTasksLock<T>(taskIds: string[], work: (unit: ISwapUnitDatasource) => Promise<T>): Promise<T>;
}
export interface ISwapUnitDatasource {
  addDismissal(requestId: string, userId: string): Promise<void>;
  deleteOverride(taskId: string, dueDate: string): Promise<void>;
  dismissals(requestId: string): Promise<string[]>;
  expireDue(taskIds: string[], now: Date): Promise<number>;
  findOverride(taskId: string, dueDate: string): Promise<null | OverrideRow>;
  findRequest(id: string): Promise<null | RequestRow>;
  insertRequest(write: SwapRequestWrite): Promise<RequestRow>;
  markState(taskId: string, dueDate: string): Promise<MarkRow | null>;
  openRequestsOn(taskId: string, dueDate: string): Promise<RequestRow[]>;
  resolveRequest(id: string, patch: SwapRequestPatch): Promise<RequestRow>;
  upsertOverride(write: OverrideWrite): Promise<OverrideRow>;
}
export type OverrideRow = Prisma.RoutineTaskTurnOverrideGetPayload<object>;
export type RequestRow = Prisma.RoutineSwapRequestGetPayload<object>;
export type RequestWithDismissalsRow = Prisma.RoutineSwapRequestGetPayload<{
  include: { dismissals: { select: { user_id: true } } };
}>;
export type TaskRefRow = Prisma.RoutineTaskGetPayload<{
  select: {
    day_period: true;
    id: true;
    name: true;
    routine: { select: { id: true; name: true } };
    time_kind: true;
    time_of_day: true;
    weight: true;
  };
}>;

type MarkRow = Prisma.RoutineTaskMarkGetPayload<object>;
