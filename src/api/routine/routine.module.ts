import { Module } from '@nestjs/common';

import { ActivityModule } from '@activity/activity.module';
import { RoutineMarkController } from '@api/routine/v1/routine-mark.controller';
import { RoutineTaskController } from '@api/routine/v1/routine-task.controller';
import { RoutineController } from '@api/routine/v1/routine.controller';
import { RoutineService } from '@api/routine/v1/routine.service';
import { FamilyModule } from '@family/family.module';
import { FinanceModule } from '@finance/finance.module';
import { NotificationModule } from '@notification/notification.module';
import { RoutineModule } from '@routine/routine.module';
import { UserModule } from '@user/user.module';

@Module({
  // The mark and task controllers first: `routines/day` and `routines/tasks/:taskId` are never read as `routines/:id`.
  controllers: [RoutineMarkController, RoutineTaskController, RoutineController],
  imports: [
    ActivityModule,
    FamilyModule,
    FinanceModule,
    NotificationModule,
    RoutineModule,
    UserModule,
  ],
  providers: [RoutineService],
})
export class RoutineAPIModule {}
