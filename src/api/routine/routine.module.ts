import { Module } from '@nestjs/common';

import { ActivityModule } from '@activity/activity.module';
import { RoutineBalanceController } from '@api/routine/v1/routine-balance.controller';
import { RoutineContextService } from '@api/routine/v1/routine-context.service';
import { RoutineMarkController } from '@api/routine/v1/routine-mark.controller';
import { RoutineNoticeController } from '@api/routine/v1/routine-notice.controller';
import { RoutineRoomController } from '@api/routine/v1/routine-room.controller';
import { RoutineRoomService } from '@api/routine/v1/routine-room.service';
import { RoutineStockService } from '@api/routine/v1/routine-stock.service';
import { RoutineSwapController } from '@api/routine/v1/routine-swap.controller';
import { RoutineTaskController } from '@api/routine/v1/routine-task.controller';
import { RoutineTemplateController } from '@api/routine/v1/routine-template.controller';
import { RoutineTemplateService } from '@api/routine/v1/routine-template.service';
import { RoutineController } from '@api/routine/v1/routine.controller';
import { RoutineService } from '@api/routine/v1/routine.service';
import { FamilyModule } from '@family/family.module';
import { FinanceModule } from '@finance/finance.module';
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
  controllers: [
    RoutineRoomController,
    RoutineTemplateController,
    RoutineNoticeController,
    RoutineSwapController,
    RoutineBalanceController,
    RoutineMarkController,
    RoutineTaskController,
    RoutineController,
  ],
  imports: [
    ActivityModule,
    FamilyModule,
    FinanceModule,
    NotificationModule,
    RoutineModule,
    StockModule,
    UserModule,
  ],
  providers: [
    RoutineContextService,
    RoutineRoomService,
    RoutineService,
    RoutineStockService,
    RoutineTemplateService,
  ],
})
export class RoutineAPIModule {}
