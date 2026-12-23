import { Inject } from '@nestjs/common';

import { SourceChain } from '@investment/application/service/SourceChain';
import { InvestmentSectorSource } from '@investment/domain/enum';
import { MarketDataProvider } from '@investment/domain/enum/MarketData';
import { IInvestmentRepository } from '@investment/domain/repository';
import { sectorLabel } from '@investment/domain/service/SectorLabels';
import { UseCase } from '@shared/application/use-case/types';
import { IBrapiQuotes } from '@shared/infra/quotes/types';

export interface BackfillAssetSectorsResult {
  // Assets that got an AUTO sector.
  filled: number;
  // Tickers whose call failed or whose list has no sector.
  skipped: number;
  // True when the brapi quota threshold of the jobs (or the circuit) stopped the run before the end.
  stopped: boolean;
}

// Spec 170 FR 26, `yarn investment:sectors:backfill`: fills the AUTO sector of BR_STOCK / BR_REIT assets that have none,
// one brapi `/quote/list` call per distinct ticker as a JOB caller (132 quota rules: the run stops when the job
// threshold is reached). Assets that already have a sector, manual or automatic, are never read or written.
export class BackfillAssetSectorsUseCase implements UseCase<BackfillAssetSectorsResult> {
  constructor(
    @Inject('IInvestmentRepository') private readonly repository: IInvestmentRepository,
    @Inject('IBrapiQuotes') private readonly brapi: IBrapiQuotes,
    private readonly chain: SourceChain,
  ) {}

  async execute(): Promise<BackfillAssetSectorsResult> {
    const assets = await this.repository.findAssetsWithoutSector();
    const byTicker = new Map<string, string[]>();

    for (const asset of assets) {
      byTicker.set(asset.ticker, [...(byTicker.get(asset.ticker) ?? []), asset.id]);
    }

    let filled = 0;
    let skipped = 0;

    for (const [ticker, ids] of byTicker) {
      let listing: { sector: null | string } | undefined;

      try {
        const answer = await this.chain.callProvider(MarketDataProvider.BRAPI, 'JOB', async () =>
          this.brapi.getListings(ticker),
        );

        if (answer === undefined) {
          return { filled, skipped, stopped: true };
        }

        listing = answer[ticker];
      } catch {
        skipped += ids.length;
        continue;
      }

      if (!listing?.sector) {
        skipped += ids.length;
        continue;
      }

      const sector = sectorLabel(listing.sector);

      for (const id of ids) {
        await this.repository.updateAsset({
          id,
          sector,
          sectorSource: InvestmentSectorSource.AUTO,
        });
        filled += 1;
      }
    }

    return { filled, skipped, stopped: false };
  }
}
