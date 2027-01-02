import { Module } from '@nestjs/common';

import { AcceptSwapRequestUseCase } from '@routine/application/use-case/AcceptSwapRequestUseCase';
import { AddGoalEntryUseCase } from '@routine/application/use-case/AddGoalEntryUseCase';
import { AddTemplateTasksToRoutineUseCase } from '@routine/application/use-case/AddTemplateTasksToRoutineUseCase';
import { ArchiveRoutineRewardUseCase } from '@routine/application/use-case/ArchiveRoutineRewardUseCase';
import { AssertRoutineLinkableUseCase } from '@routine/application/use-case/AssertRoutineLinkableUseCase';
import { CancelMemberRedemptionsUseCase } from '@routine/application/use-case/CancelMemberRedemptionsUseCase';
import { CancelRedemptionUseCase } from '@routine/application/use-case/CancelRedemptionUseCase';
import { CancelSwapRequestUseCase } from '@routine/application/use-case/CancelSwapRequestUseCase';
import { CleanupSwapRequestsUseCase } from '@routine/application/use-case/CleanupSwapRequestsUseCase';
import { ClearRoutinePointsGoalUseCase } from '@routine/application/use-case/ClearRoutinePointsGoalUseCase';
import { ConfirmRedemptionUseCase } from '@routine/application/use-case/ConfirmRedemptionUseCase';
import { CountMarksUseCase } from '@routine/application/use-case/CountMarksUseCase';
import { CountRoutineCommentsUseCase } from '@routine/application/use-case/CountRoutineCommentsUseCase';
import { CountStockLinksByItemsUseCase } from '@routine/application/use-case/CountStockLinksByItemsUseCase';
import { CreateOccurrenceCommentUseCase } from '@routine/application/use-case/CreateOccurrenceCommentUseCase';
import { CreateRoutineRewardUseCase } from '@routine/application/use-case/CreateRoutineRewardUseCase';
import { CreateRoutineRoomUseCase } from '@routine/application/use-case/CreateRoutineRoomUseCase';
import { CreateRoutineTaskUseCase } from '@routine/application/use-case/CreateRoutineTaskUseCase';
import { CreateRoutineUseCase } from '@routine/application/use-case/CreateRoutineUseCase';
import { CreateRoutineWithTasksUseCase } from '@routine/application/use-case/CreateRoutineWithTasksUseCase';
import { CreateSwapRequestUseCase } from '@routine/application/use-case/CreateSwapRequestUseCase';
import { DeleteGoalEntryUseCase } from '@routine/application/use-case/DeleteGoalEntryUseCase';
import { DeleteMemberCommentReadsUseCase } from '@routine/application/use-case/DeleteMemberCommentReadsUseCase';
import { DeleteOccurrenceCommentUseCase } from '@routine/application/use-case/DeleteOccurrenceCommentUseCase';
import { DeleteRoutinePointsByFamilyUseCase } from '@routine/application/use-case/DeleteRoutinePointsByFamilyUseCase';
import { DeleteRoutineRoomUseCase } from '@routine/application/use-case/DeleteRoutineRoomUseCase';
import { DeleteRoutinesByOwnerUseCase } from '@routine/application/use-case/DeleteRoutinesByOwnerUseCase';
import { DeleteRoutineTaskUseCase } from '@routine/application/use-case/DeleteRoutineTaskUseCase';
import { DeleteRoutineTemplatesByOwnerUseCase } from '@routine/application/use-case/DeleteRoutineTemplatesByOwnerUseCase';
import { DeleteRoutineTemplateUseCase } from '@routine/application/use-case/DeleteRoutineTemplateUseCase';
import { DeleteRoutineUseCase } from '@routine/application/use-case/DeleteRoutineUseCase';
import { DeleteTaskMarkUseCase } from '@routine/application/use-case/DeleteTaskMarkUseCase';
import { DeleteUserRedemptionsUseCase } from '@routine/application/use-case/DeleteUserRedemptionsUseCase';
import { FilterOpenSwapRequestsUseCase } from '@routine/application/use-case/FilterOpenSwapRequestsUseCase';
import { GetDueTimedOccurrencesUseCase } from '@routine/application/use-case/GetDueTimedOccurrencesUseCase';
import { GetGoalDaysUseCase } from '@routine/application/use-case/GetGoalDaysUseCase';
import { GetGoalDayUseCase } from '@routine/application/use-case/GetGoalDayUseCase';
import { GetGoalSeriesUseCase } from '@routine/application/use-case/GetGoalSeriesUseCase';
import { GetMaintenanceListUseCase } from '@routine/application/use-case/GetMaintenanceListUseCase';
import { GetMissedStreaksUseCase } from '@routine/application/use-case/GetMissedStreaksUseCase';
import { GetOccurrenceCommentCountsUseCase } from '@routine/application/use-case/GetOccurrenceCommentCountsUseCase';
import { GetOccurrenceCommentsUseCase } from '@routine/application/use-case/GetOccurrenceCommentsUseCase';
import { GetPointsRequestsToAnswerUseCase } from '@routine/application/use-case/GetPointsRequestsToAnswerUseCase';
import { GetRoutineBalanceUseCase } from '@routine/application/use-case/GetRoutineBalanceUseCase';
import { GetRoutineByIdUseCase } from '@routine/application/use-case/GetRoutineByIdUseCase';
import { GetRoutineDaySummaryForUsersUseCase } from '@routine/application/use-case/GetRoutineDaySummaryForUsersUseCase';
import { GetRoutineDayUseCase } from '@routine/application/use-case/GetRoutineDayUseCase';
import { GetRoutineHomeUseCase } from '@routine/application/use-case/GetRoutineHomeUseCase';
import { GetRoutineLookupsUseCase } from '@routine/application/use-case/GetRoutineLookupsUseCase';
import { GetRoutineMutesUseCase } from '@routine/application/use-case/GetRoutineMutesUseCase';
import { GetRoutineNoticesTodayUseCase } from '@routine/application/use-case/GetRoutineNoticesTodayUseCase';
import { GetRoutineOverdueUseCase } from '@routine/application/use-case/GetRoutineOverdueUseCase';
import { GetRoutinePersonReportUseCase } from '@routine/application/use-case/GetRoutinePersonReportUseCase';
import { GetRoutinePointsLedgerUseCase } from '@routine/application/use-case/GetRoutinePointsLedgerUseCase';
import { GetRoutinePointsUseCase } from '@routine/application/use-case/GetRoutinePointsUseCase';
import { GetRoutineReportForUsersUseCase } from '@routine/application/use-case/GetRoutineReportForUsersUseCase';
import { GetRoutineReportUseCase } from '@routine/application/use-case/GetRoutineReportUseCase';
import { GetRoutineStockLabelsUseCase } from '@routine/application/use-case/GetRoutineStockLabelsUseCase';
import { GetRoutineTemplateUseCase } from '@routine/application/use-case/GetRoutineTemplateUseCase';
import { GetRoutineUpcomingRemindersUseCase } from '@routine/application/use-case/GetRoutineUpcomingRemindersUseCase';
import { GetRoutineWeekUseCase } from '@routine/application/use-case/GetRoutineWeekUseCase';
import { GetSwapOptionsUseCase } from '@routine/application/use-case/GetSwapOptionsUseCase';
import { GetSwapRequestsUseCase } from '@routine/application/use-case/GetSwapRequestsUseCase';
import { GetSwapTaskRefsUseCase } from '@routine/application/use-case/GetSwapTaskRefsUseCase';
import { GetTaskExpenseContextUseCase } from '@routine/application/use-case/GetTaskExpenseContextUseCase';
import { GetTaskHistoryUseCase } from '@routine/application/use-case/GetTaskHistoryUseCase';
import { GetTasksHistorySummaryUseCase } from '@routine/application/use-case/GetTasksHistorySummaryUseCase';
import { GetTasksStockDemandsUseCase } from '@routine/application/use-case/GetTasksStockDemandsUseCase';
import { GetTaskTurnsUseCase } from '@routine/application/use-case/GetTaskTurnsUseCase';
import { ListRoutineRoomsUseCase } from '@routine/application/use-case/ListRoutineRoomsUseCase';
import { ListRoutinesUseCase } from '@routine/application/use-case/ListRoutinesUseCase';
import { ListRoutineTemplatesUseCase } from '@routine/application/use-case/ListRoutineTemplatesUseCase';
import { MarkOccurrenceCommentsReadUseCase } from '@routine/application/use-case/MarkOccurrenceCommentsReadUseCase';
import { RefuseRedemptionUseCase } from '@routine/application/use-case/RefuseRedemptionUseCase';
import { RefuseSwapRequestUseCase } from '@routine/application/use-case/RefuseSwapRequestUseCase';
import { RelinkStockItemsUseCase } from '@routine/application/use-case/RelinkStockItemsUseCase';
import { RemoveRoutineAssigneesByMemberUseCase } from '@routine/application/use-case/RemoveRoutineAssigneesByMemberUseCase';
import { RemoveStockLinksUseCase } from '@routine/application/use-case/RemoveStockLinksUseCase';
import { ReorderRoutineRoomsUseCase } from '@routine/application/use-case/ReorderRoutineRoomsUseCase';
import { RequestRedemptionUseCase } from '@routine/application/use-case/RequestRedemptionUseCase';
import { SaveRoutineAsTemplateUseCase } from '@routine/application/use-case/SaveRoutineAsTemplateUseCase';
import { SetGoalDayGoalUseCase } from '@routine/application/use-case/SetGoalDayGoalUseCase';
import { SetOccurrenceOwnerUseCase } from '@routine/application/use-case/SetOccurrenceOwnerUseCase';
import { SetRoutineMuteUseCase } from '@routine/application/use-case/SetRoutineMuteUseCase';
import { SetRoutinePointsEnabledUseCase } from '@routine/application/use-case/SetRoutinePointsEnabledUseCase';
import { SetRoutinePointsGoalUseCase } from '@routine/application/use-case/SetRoutinePointsGoalUseCase';
import { SetTaskMarkExpenseRowUseCase } from '@routine/application/use-case/SetTaskMarkExpenseRowUseCase';
import { SetTaskMarkUseCase } from '@routine/application/use-case/SetTaskMarkUseCase';
import { SkipTaskMarksBatchUseCase } from '@routine/application/use-case/SkipTaskMarksBatchUseCase';
import { UpdateOccurrenceCommentUseCase } from '@routine/application/use-case/UpdateOccurrenceCommentUseCase';
import { UpdateRoutineRewardUseCase } from '@routine/application/use-case/UpdateRoutineRewardUseCase';
import { UpdateRoutineRoomUseCase } from '@routine/application/use-case/UpdateRoutineRoomUseCase';
import { UpdateRoutineTaskUseCase } from '@routine/application/use-case/UpdateRoutineTaskUseCase';
import { UpdateRoutineTemplateUseCase } from '@routine/application/use-case/UpdateRoutineTemplateUseCase';
import { UpdateRoutineUseCase } from '@routine/application/use-case/UpdateRoutineUseCase';
import { RoutineCommentDatasource } from '@routine/data/datasource/RoutineCommentDatasource';
import { RoutineDatasource } from '@routine/data/datasource/RoutineDatasource';
import { RoutineGoalDatasource } from '@routine/data/datasource/RoutineGoalDatasource';
import { RoutineMarkDatasource } from '@routine/data/datasource/RoutineMarkDatasource';
import { RoutineNoticeDatasource } from '@routine/data/datasource/RoutineNoticeDatasource';
import { RoutinePointsDatasource } from '@routine/data/datasource/RoutinePointsDatasource';
import { RoutineRoomDatasource } from '@routine/data/datasource/RoutineRoomDatasource';
import { RoutineStockDatasource } from '@routine/data/datasource/RoutineStockDatasource';
import { RoutineSwapDatasource } from '@routine/data/datasource/RoutineSwapDatasource';
import { RoutineTemplateDatasource } from '@routine/data/datasource/RoutineTemplateDatasource';
import { RoutineCommentRepository } from '@routine/data/repository/RoutineCommentRepository';
import { RoutineGoalRepository } from '@routine/data/repository/RoutineGoalRepository';
import { RoutineMarkRepository } from '@routine/data/repository/RoutineMarkRepository';
import { RoutineNoticeRepository } from '@routine/data/repository/RoutineNoticeRepository';
import { RoutinePointsRepository } from '@routine/data/repository/RoutinePointsRepository';
import { RoutineRepository } from '@routine/data/repository/RoutineRepository';
import { RoutineRoomRepository } from '@routine/data/repository/RoutineRoomRepository';
import { RoutineStockRepository } from '@routine/data/repository/RoutineStockRepository';
import { RoutineSwapRepository } from '@routine/data/repository/RoutineSwapRepository';
import { RoutineTemplateRepository } from '@routine/data/repository/RoutineTemplateRepository';

const USE_CASES = [
  CreateRoutineRoomUseCase,
  DeleteRoutineRoomUseCase,
  GetMaintenanceListUseCase,
  ListRoutineRoomsUseCase,
  ReorderRoutineRoomsUseCase,
  UpdateRoutineRoomUseCase,
  AddTemplateTasksToRoutineUseCase,
  CreateRoutineWithTasksUseCase,
  DeleteRoutineTemplatesByOwnerUseCase,
  DeleteRoutineTemplateUseCase,
  GetRoutineTemplateUseCase,
  ListRoutineTemplatesUseCase,
  SaveRoutineAsTemplateUseCase,
  UpdateRoutineTemplateUseCase,
  AcceptSwapRequestUseCase,
  AssertRoutineLinkableUseCase,
  GetRoutineLookupsUseCase,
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
  // Spec 188: the open date of a task with an expense plan and the finance row a DONE mark created.
  GetTaskExpenseContextUseCase,
  SetTaskMarkExpenseRowUseCase,
  SkipTaskMarksBatchUseCase,
  UpdateRoutineTaskUseCase,
  UpdateRoutineUseCase,
  CountStockLinksByItemsUseCase,
  GetRoutineStockLabelsUseCase,
  GetTasksStockDemandsUseCase,
  RelinkStockItemsUseCase,
  RemoveStockLinksUseCase,
  // Spec 189: points and rewards between adults.
  ArchiveRoutineRewardUseCase,
  CancelMemberRedemptionsUseCase,
  CancelRedemptionUseCase,
  ClearRoutinePointsGoalUseCase,
  ConfirmRedemptionUseCase,
  CreateRoutineRewardUseCase,
  DeleteRoutinePointsByFamilyUseCase,
  DeleteUserRedemptionsUseCase,
  GetPointsRequestsToAnswerUseCase,
  GetRoutinePointsLedgerUseCase,
  GetRoutinePointsUseCase,
  RefuseRedemptionUseCase,
  RequestRedemptionUseCase,
  SetRoutinePointsEnabledUseCase,
  SetRoutinePointsGoalUseCase,
  UpdateRoutineRewardUseCase,
  // Spec 190: comments on the occurrence.
  AddGoalEntryUseCase,
  CountRoutineCommentsUseCase,
  DeleteGoalEntryUseCase,
  GetGoalDaysUseCase,
  GetGoalDayUseCase,
  GetGoalSeriesUseCase,
  SetGoalDayGoalUseCase,
  CreateOccurrenceCommentUseCase,
  DeleteMemberCommentReadsUseCase,
  DeleteOccurrenceCommentUseCase,
  GetOccurrenceCommentCountsUseCase,
  GetOccurrenceCommentsUseCase,
  MarkOccurrenceCommentsReadUseCase,
  UpdateOccurrenceCommentUseCase,
];

// Spec 173: routines and tasks. Spec 174: the marks of their occurrences. The module imports no other module: the API layer passes the readable owners, the
// family member ids and the icon catalog.
@Module({
  exports: USE_CASES,
  providers: [
    ...USE_CASES,
    { provide: 'IRoutineCommentDatasource', useClass: RoutineCommentDatasource },
    { provide: 'IRoutineCommentRepository', useClass: RoutineCommentRepository },
    { provide: 'IRoutineDatasource', useClass: RoutineDatasource },
    { provide: 'IRoutineGoalDatasource', useClass: RoutineGoalDatasource },
    { provide: 'IRoutineGoalRepository', useClass: RoutineGoalRepository },
    { provide: 'IRoutineMarkDatasource', useClass: RoutineMarkDatasource },
    { provide: 'IRoutineMarkRepository', useClass: RoutineMarkRepository },
    { provide: 'IRoutineNoticeDatasource', useClass: RoutineNoticeDatasource },
    { provide: 'IRoutineNoticeRepository', useClass: RoutineNoticeRepository },
    { provide: 'IRoutinePointsDatasource', useClass: RoutinePointsDatasource },
    { provide: 'IRoutinePointsRepository', useClass: RoutinePointsRepository },
    { provide: 'IRoutineRepository', useClass: RoutineRepository },
    { provide: 'IRoutineStockDatasource', useClass: RoutineStockDatasource },
    { provide: 'IRoutineStockRepository', useClass: RoutineStockRepository },
    { provide: 'IRoutineSwapDatasource', useClass: RoutineSwapDatasource },
    { provide: 'IRoutineSwapRepository', useClass: RoutineSwapRepository },
    { provide: 'IRoutineRoomDatasource', useClass: RoutineRoomDatasource },
    { provide: 'IRoutineRoomRepository', useClass: RoutineRoomRepository },
    { provide: 'IRoutineTemplateDatasource', useClass: RoutineTemplateDatasource },
    { provide: 'IRoutineTemplateRepository', useClass: RoutineTemplateRepository },
  ],
})
export class RoutineModule {}
