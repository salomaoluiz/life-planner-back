import { Module } from '@nestjs/common';

import { FamilyMemberController } from '@api/family-member/v1/family-member.controller';
import { FamilyMemberService } from '@api/family-member/v1/family-member.service';
import { FamilyModule } from '@family/family.module';
import { FinanceModule } from '@finance/finance.module';
import { NotificationModule } from '@notification/notification.module';
import { RoutineModule } from '@routine/routine.module';
import { TravelModule } from '@travel/travel.module';
import { UserModule } from '@user/user.module';

@Module({
  controllers: [FamilyMemberController],
  imports: [
    FamilyModule,
    FinanceModule,
    NotificationModule,
    RoutineModule,
    TravelModule,
    UserModule,
  ],
  providers: [FamilyMemberService],
})
export class FamilyMemberAPIModule {}
