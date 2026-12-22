import { Inject, Injectable, Optional } from '@nestjs/common';

import { saoPauloToday } from '@finance/application/service/SaoPauloToday';
import { MaterializeGoalItemsUseCase } from '@finance/application/use-case/MaterializeGoalItemsUseCase';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { IFinanceOwnerVersionRepository } from '@finance/domain/repository';
import { EnvService } from '@shared/infra/env/env.service';

export const GOAL_ITEMS_GATE_CLOCK = 'GOAL_ITEMS_GATE_CLOCK';

interface Entry {
  expiresAt: number;
  hasGoals: boolean;
  version: number;
}

// Spec 168 FR 17: every read that returns inbox items, goals, the Home upcoming card or the 166 figures first
// recalculates the goal items of the owners it reads, at most once per owner for the TTL (081 pattern). An owner is
// skipped while its entry is fresh AND (it had no goals, or the finance data version of 092 is the same); concurrent
// reads of the same owners share ONE run. In memory and per instance; an unknown or expired owner always runs.
@Injectable()
export class GoalItemsGate {
  private readonly entries = new Map<string, Entry>();
  private readonly flights = new Map<string, Promise<void>>();

  constructor(
    @Inject(EnvService) private readonly env: EnvService,
    @Inject('IFinanceOwnerVersionRepository')
    private readonly versionRepository: IFinanceOwnerVersionRepository,
    @Inject(MaterializeGoalItemsUseCase)
    private readonly materializeUseCase: MaterializeGoalItemsUseCase,
    @Optional() @Inject(GOAL_ITEMS_GATE_CLOCK) private readonly clock: () => number = Date.now,
  ) {}

  // Forget what is known about owners (a goal write or a test).
  invalidate(ownerIds: string[]): void {
    for (const ownerId of ownerIds) {
      this.entries.delete(ownerId);
    }
  }

  async run(owners: OwnerAccess[], today: string = saoPauloToday()): Promise<void> {
    const writable = owners.filter((owner) => !owner.archived);

    if (writable.length === 0) {
      return;
    }

    const ttl = this.env.financeGoalGateTtlMs;

    if (ttl <= 0) {
      await this.materializeUseCase.execute({ owners: writable, today });

      return;
    }

    const now = this.clock();
    const fresh = (owner: OwnerAccess) => {
      const entry = this.entries.get(owner.ownerId);

      return entry !== undefined && entry.expiresAt > now ? entry : undefined;
    };
    // An owner known to hold no goal needs no query at all.
    const toCheck = writable.filter((owner) => fresh(owner)?.hasGoals !== false);

    if (toCheck.length === 0) {
      return;
    }

    const versions = await this.versionRepository.findVersions(toCheck);
    const stale = toCheck.filter((owner, index) => {
      const entry = fresh(owner);

      return entry === undefined || entry.version !== versions[index];
    });

    if (stale.length === 0) {
      return;
    }

    const key = [...new Set(stale.map((owner) => owner.ownerId))].sort().join(',');
    const running = this.flights.get(key);

    if (running) {
      return running;
    }

    const flight = this.materializeUseCase
      .execute({ owners: stale, today })
      .then((result) => {
        for (const owner of stale) {
          this.entries.set(owner.ownerId, {
            expiresAt: this.clock() + ttl,
            hasGoals: result.ownerIds.includes(owner.ownerId),
            version: versions[toCheck.indexOf(owner)] ?? 0,
          });
        }
      })
      .finally(() => {
        this.flights.delete(key);
      });

    this.flights.set(key, flight);

    return flight;
  }
}
