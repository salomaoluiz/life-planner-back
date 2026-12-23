import 'dotenv/config';

import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { BackfillAssetSectorsUseCase } from '@investment/application/use-case/BackfillAssetSectorsUseCase';
import { InvestmentModule } from '@investment/investment.module';
import { SharedModule } from '@shared/shared.module';

// Spec 170 FR 26: `yarn investment:sectors:backfill` fills the AUTO sector of the BR_STOCK / BR_REIT assets that have
// none, with one brapi list call per ticker inside the job quota (spec 132). Exit 0 = every asset was tried,
// 1 = the run stopped at the quota threshold (run it again later, it only touches assets still without a sector).
@Module({ imports: [SharedModule, InvestmentModule] })
class BackfillModule {}

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(BackfillModule, { logger: ['error'] });

  try {
    const { filled, skipped, stopped } = await app.get(BackfillAssetSectorsUseCase).execute();

    console.log(
      `investment sectors: ${filled} filled, ${skipped} skipped${stopped ? ', stopped at the quota threshold' : ''}`,
    );
    process.exitCode = stopped ? 1 : 0;
  } finally {
    await app.close();
  }
}

void main();
