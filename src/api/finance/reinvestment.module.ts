import { Global, Module } from '@nestjs/common';

import { InvestmentReinvestmentTotalsSource } from '@api/finance/v1/investment-reinvestment-totals.source';
import { ReinvestmentSyncService } from '@api/finance/v1/reinvestment-sync.service';
import { REINVESTMENT_TOTALS_SOURCE } from '@finance/domain/repository';
import { FinanceModule } from '@finance/finance.module';
import { REINVESTMENT_SYNC } from '@investment/domain/repository';
import { InvestmentModule } from '@investment/investment.module';
import { NotificationModule } from '@notification/notification.module';

// Spec 165: binds both cross-module ports in the API layer (modules never import each other): finance's totals preview
// port to the investment use case, and investment's reinvestment sync port to the finance recalculation service.
// Global so the finance and investment module providers can inject them (same pattern as ExternalProjectionModule).
@Global()
@Module({
  exports: [REINVESTMENT_SYNC, REINVESTMENT_TOTALS_SOURCE],
  imports: [FinanceModule, InvestmentModule, NotificationModule],
  providers: [
    ReinvestmentSyncService,
    { provide: REINVESTMENT_SYNC, useExisting: ReinvestmentSyncService },
    InvestmentReinvestmentTotalsSource,
    { provide: REINVESTMENT_TOTALS_SOURCE, useExisting: InvestmentReinvestmentTotalsSource },
  ],
})
export class ReinvestmentModule {}
