import { Module } from '@nestjs/common';

import { TripController } from '@api/travel/v1/trip.controller';
import { TripService } from '@api/travel/v1/trip.service';
import { FamilyModule } from '@family/family.module';
import { FinanceModule } from '@finance/finance.module';
import { TravelModule } from '@travel/travel.module';
import { UserModule } from '@user/user.module';

@Module({
  controllers: [TripController],
  imports: [FamilyModule, FinanceModule, TravelModule, UserModule],
  providers: [TripService],
})
export class TravelAPIModule {}
