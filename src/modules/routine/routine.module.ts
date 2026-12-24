import { Module } from '@nestjs/common';

import { AcceptSwapRequestUseCase } from '@routine/application/use-case/AcceptSwapRequestUseCase';
import { CancelSwapRequestUseCase } from '@routine/application/use-case/CancelSwapRequestUseCase';
import { CleanupSwapRequestsUseCase } from '@routine/application/use-case/CleanupSwapRequestsUseCase';
import { CountMarksUseCase } from '@routine/application/use-case/CountMarksUseCase';
import { CreateRoutineTaskUseCase } from '@routine/application/use-case/CreateRoutineTaskUseCase';
import { CreateRoutineUseCase } from '@routine/application/use-case/CreateRoutineUseCase';
import { CreateSwapRequestUseCase } from '@routine/application/use-case/CreateSwapRequestUseCase';
import { DeleteRoutinesByOwnerUseCase } from '@routine/application/use-case/DeleteRoutinesByOwnerUseCase';
import { DeleteRoutineTaskUseCase } from '@routine/application/use-case/DeleteRoutineTaskUseCase';
import { DeleteRoutineUseCase } from '@routine/application/use-case/DeleteRoutineUseCase';
import { DeleteTaskMarkUseCase } from '@routine/application/use-case/DeleteTaskMarkUseCase';
import { FilterOpenSwapRequestsUseCase } from '@routine/application/use-case/FilterOpenSwapRequestsUseCase';
import { GetDueTimedOccurrencesUseCase } from '@routine/application/use-case/GetDueTimedOccurrencesUseCase';
import { GetMissedStreaksUseCase } from '@routine/application/use-case/GetMissedStreaksUseCase';
import { GetRoutineBalanceUseCase } from '@routine/application/use-case/GetRoutineBalanceUseCase';
import { GetRoutineByIdUseCase } from '@routine/application/use-case/GetRoutineByIdUseCase';
import { GetRoutineDaySummaryForUsersUseCase } from '@routine/application/use-case/GetRoutineDaySummaryForUsersUseCase';
import { GetRoutineDayUseCase } from '@routine/application/use-case/GetRoutineDayUseCase';
import { GetRoutineHomeUseCase } from '@routine/application/use-case/GetRoutineHomeUseCase';
import { GetRoutineMutesUseCase } from '@routine/application/use-case/GetRoutineMutesUseCase';
import { GetRoutineNoticesTodayUseCase } from '@routine/application/use-case/GetRoutineNoticesTodayUseCase';
import { GetRoutineOverdueUseCase } from '@routine/application/use-case/GetRoutineOverdueUseCase';
import { GetRoutinePersonReportUseCase } from '@routine/application/use-case/GetRoutinePersonReportUseCase';
import { GetRoutineReportForUsersUseCase } from '@routine/application/use-case/GetRoutineReportForUsersUseCase';
import { GetRoutineReportUseCase } from '@routine/application/use-case/GetRoutineReportUseCase';
import { GetRoutineUpcomingRemindersUseCase } from '@routine/application/use-case/GetRoutineUpcomingRemindersUseCase';
import { GetRoutineWeekUseCase } from '@routine/application/use-case/GetRoutineWeekUseCase';
import { GetSwapOptionsUseCase } from '@routine/application/use-case/GetSwapOptionsUseCase';
import { GetSwapRequestsUseCase } from '@routine/application/use-case/GetSwapRequestsUseCase';
import { GetSwapTaskRefsUseCase } from '@routine/application/use-case/GetSwapTaskRefsUseCase';
import { GetTaskHistoryUseCase } from '@routine/application/use-case/GetTaskHistoryUseCase';
import { GetTasksHistorySummaryUseCase } from '@routine/application/use-case/GetTasksHistorySummaryUseCase';
import { GetTaskTurnsUseCase } from '@routine/application/use-case/GetTaskTurnsUseCase';
import { ListRoutinesUseCase } from '@routine/application/use-case/ListRoutinesUseCase';
import { RefuseSwapRequestUseCase } from '@routine/application/use-case/RefuseSwapRequestUseCase';
import { RemoveRoutineAssigneesByMemberUseCase } from '@routine/application/use-case/RemoveRoutineAssigneesByMemberUseCase';
import { SetOccurrenceOwnerUseCase } from '@routine/application/use-case/SetOccurrenceOwnerUseCase';
import { SetRoutineMuteUseCase } from '@routine/application/use-case/SetRoutineMuteUseCase';
import { SetTaskMarkUseCase } from '@routine/application/use-case/SetTaskMarkUseCase';
import { SkipTaskMarksBatchUseCase } from '@routine/application/use-case/SkipTaskMarksBatchUseCase';
import { UpdateRoutineTaskUseCase } from '@routine/application/use-case/UpdateRoutineTaskUseCase';
import { UpdateRoutineUseCase } from '@routine/application/use-case/UpdateRoutineUseCase';
import { RoutineDatasource } from '@routine/data/datasource/RoutineDatasource';
import { RoutineMarkDatasource } from '@routine/data/datasource/RoutineMarkDatasource';
import { RoutineNoticeDatasource } from '@routine/data/datasource/RoutineNoticeDatasource';
import { RoutineSwapDatasource } from '@routine/data/datasource/RoutineSwapDatasource';
import { RoutineMarkRepository } from '@routine/data/repository/RoutineMarkRepository';
import { RoutineNoticeRepository } from '@routine/data/repository/RoutineNoticeRepository';
import { RoutineRepository } from '@routine/data/repository/RoutineRepository';
import { RoutineSwapRepository } from '@routine/data/repository/RoutineSwapRepository';

const USE_CASES = [
  AcceptSwapRequestUseCase,
  CancelSwapRequestUseCase,
  CleanupSwapRequestsUseCase,
  CreateSwapRequestUseCase,
  FilterOpenSwapRequestsUseCase,
  GetSwapOptionsUseCase,
  GetSwapRequestsUseCase,
  GetSwapTaskRefsUseCase,
  GetTaskTurnsUseCase,
  RefuseSwapRequestUseCase,
  SetOccurrenceOwnerUseCase,
  CountMarksUseCase,
  CreateRoutineTaskUseCase,
  CreateRoutineUseCase,
  DeleteRoutinesByOwnerUseCase,
  DeleteRoutineTaskUseCase,
  DeleteRoutineUseCase,
  DeleteTaskMarkUseCase,
  GetDueTimedOccurrencesUseCase,
  GetMissedStreaksUseCase,
  GetRoutineBalanceUseCase,
  GetRoutineByIdUseCase,
  GetRoutineDayUseCase,
  GetRoutineDaySummaryForUsersUseCase,
  GetRoutineHomeUseCase,
  GetRoutineMutesUseCase,
  GetRoutineNoticesTodayUseCase,
  GetRoutineOverdueUseCase,
  GetRoutinePersonReportUseCase,
  GetRoutineReportForUsersUseCase,
  GetRoutineReportUseCase,
  GetRoutineUpcomingRemindersUseCase,
  GetRoutineWeekUseCase,
  GetTaskHistoryUseCase,
  GetTasksHistorySummaryUseCase,
  ListRoutinesUseCase,
  RemoveRoutineAssigneesByMemberUseCase,
  SetRoutineMuteUseCase,
  SetTaskMarkUseCase,
  SkipTaskMarksBatchUseCase,
  UpdateRoutineTaskUseCase,
  UpdateRoutineUseCase,
];

// Spec 173: routines and tasks. Spec 174: the marks of their occurrences. The module imports no other module: the API layer passes the readable owners, the
// family member ids and the icon catalog.
@Module({
  exports: USE_CASES,
  providers: [
    ...USE_CASES,
    { provide: 'IRoutineDatasource', useClass: RoutineDatasource },
    { provide: 'IRoutineMarkDatasource', useClass: RoutineMarkDatasource },
    { provide: 'IRoutineMarkRepository', useClass: RoutineMarkRepository },
    { provide: 'IRoutineNoticeDatasource', useClass: RoutineNoticeDatasource },
    { provide: 'IRoutineNoticeRepository', useClass: RoutineNoticeRepository },
    { provide: 'IRoutineRepository', useClass: RoutineRepository },
    { provide: 'IRoutineSwapDatasource', useClass: RoutineSwapDatasource },
    { provide: 'IRoutineSwapRepository', useClass: RoutineSwapRepository },
  ],
})
export class RoutineModule {}
