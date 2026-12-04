import { Inject, Injectable } from '@nestjs/common';

import { AssetRef, IAnalysisRepository } from '@investment/domain/repository';

// Spec 142 FR 9-10: keeps the groups of an asset in step with its owner and class after a write. A new asset (create,
// conversion destination) is linked to the default groups of its class; a class or owner change first drops the links to
// groups that no longer fit. Idempotent, one transaction, run after the asset write like the 141 agenda sync.
@Injectable()
export class AnalysisGroupSync {
  constructor(@Inject('IAnalysisRepository') private readonly analysis: IAnalysisRepository) {}

  async onChanged(asset: AssetRef): Promise<void> {
    await this.analysis.syncAssetDefaults(asset, true);
  }

  async onCreated(asset: AssetRef): Promise<void> {
    await this.analysis.syncAssetDefaults(asset, false);
  }
}
