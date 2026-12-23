import { Module } from '@nestjs/common';

import { ActivityModule } from '@activity/activity.module';
import { RoutineTaskController } from '@api/routine/v1/routine-task.controller';
import { RoutineController } from '@api/routine/v1/routine.controller';
import { RoutineService } from '@api/routine/v1/routine.service';
import { FamilyModule } from '@family/family.module';
import { FinanceModule } from '@finance/finance.module';
import { RoutineModule } from '@routine/routine.module';
import { UserModule } from '@user/user.module';

@Module({
  // `RoutineTaskController` first: `routines/tasks/:taskId` is never read as `routines/:id`.
  controllers: [RoutineTaskController, RoutineController],
  imports: [ActivityModule, FamilyModule, FinanceModule, RoutineModule, UserModule],
  providers: [RoutineService],
})
export class RoutineAPIModule {}
