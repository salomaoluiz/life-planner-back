import { Module } from '@nestjs/common';

import { ActivityModule } from '@activity/activity.module';
import { RoutineBalanceController } from '@api/routine/v1/routine-balance.controller';
import { RoutineCommentController } from '@api/routine/v1/routine-comment.controller';
import { RoutineCommentService } from '@api/routine/v1/routine-comment.service';
import { RoutineContextService } from '@api/routine/v1/routine-context.service';
import { RoutineExpenseController } from '@api/routine/v1/routine-expense.controller';
import { RoutineExpenseService } from '@api/routine/v1/routine-expense.service';
import { RoutineGoalController } from '@api/routine/v1/routine-goal.controller';
import { RoutineGoalService } from '@api/routine/v1/routine-goal.service';
import { RoutineMarkController } from '@api/routine/v1/routine-mark.controller';
import { RoutineNoticeController } from '@api/routine/v1/routine-notice.controller';
import { RoutinePointsController } from '@api/routine/v1/routine-points.controller';
import { RoutinePointsService } from '@api/routine/v1/routine-points.service';
import { RoutineRoomController } from '@api/routine/v1/routine-room.controller';
import { RoutineRoomService } from '@api/routine/v1/routine-room.service';
import { RoutineStockService } from '@api/routine/v1/routine-stock.service';
import { RoutineSwapController } from '@api/routine/v1/routine-swap.controller';
import { RoutineTaskExpenseService } from '@api/routine/v1/routine-task-expense.service';
import { RoutineTaskController } from '@api/routine/v1/routine-task.controller';
import { RoutineTemplateController } from '@api/routine/v1/routine-template.controller';
import { RoutineTemplateService } from '@api/routine/v1/routine-template.service';
import { RoutineController } from '@api/routine/v1/routine.controller';
import { RoutineService } from '@api/routine/v1/routine.service';
import { FamilyModule } from '@family/family.module';
import { FinanceModule } from '@finance/finance.module';
import { InvestmentModule } from '@investment/investment.module';
import { NotificationModule } from '@notification/notification.module';
import { RoutineModule } from '@routine/routine.module';
import { StockModule } from '@stock/stock.module';
import { UserModule } from '@user/user.module';

@Module({
  // Spec 185: the room controller is first so `routines/rooms[/order|/:roomId]` and `routines/maintenance` are never read as
  // `routines/:id`. Spec 184: the template controller is next so `routines/templates[/:id]` is never read as `routines/:id`.
  // The notice, swap, balance, mark and task controllers first: `routines/notices/today`, `routines/:id/notices`,
  // `routines/swap-requests`, `routines/swap-options`, `routines/balance`, `routines/day`, `routines/week`,
  // `routines/overdue`, `routines/report`, `routines/report/person/:userKey` and `routines/tasks/:taskId` are never read as `routines/:id`.
  // Spec 189: the points controller is before `RoutineController` too, so `routines/points[...]`, `routines/rewards[...]` and
  // `routines/redemptions/:id/...` are never read as `routines/:id`.
  // Spec 190: the comment controller is the first, so `routines/tasks/:taskId/occurrences/...` and `routines/comments/:commentId`
  // are never read as `routines/:id`.
  // Spec 191: the goal controller is second, so `routines/tasks/:taskId/goal-days/...` and `routines/goal-entries/:entryId` are never
  // read as `routines/:id`.
  // Spec 187: the expense controller is before `RoutineController`, so `routines/:id/expenses[...]` and `routines/:id/expense-links/:rowId`
  // are never read as `routines/:id`.
  controllers: [
    RoutineCommentController,
    RoutineGoalController,
    RoutineRoomController,
    RoutineTemplateController,
    RoutineNoticeController,
    RoutineSwapController,
    RoutinePointsController,
    RoutineBalanceController,
    RoutineMarkController,
    RoutineTaskController,
    RoutineExpenseController,
    RoutineController,
  ],
  imports: [
    ActivityModule,
    FamilyModule,
    FinanceModule,
    InvestmentModule,
    NotificationModule,
    RoutineModule,
    StockModule,
    UserModule,
  ],
  providers: [
    RoutineCommentService,
    RoutineContextService,
    RoutineExpenseService,
    RoutineGoalService,
    RoutinePointsService,
    RoutineRoomService,
    RoutineService,
    RoutineStockService,
    RoutineTaskExpenseService,
    RoutineTemplateService,
  ],
})
export class RoutineAPIModule {}
