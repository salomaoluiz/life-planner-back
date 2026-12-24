export interface IRoutineNoticeDatasource {
  create(routineId: string, userId: string): Promise<void>;
  delete(routineId: string, userId: string): Promise<void>;
  exists(routineId: string, userId: string): Promise<boolean>;
  findByRoutines(routineIds: string[]): Promise<{ routine_id: string; user_id: string }[]>;
  findByUser(userId: string): Promise<{ routine_id: string }[]>;
}
