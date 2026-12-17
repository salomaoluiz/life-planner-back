import { Injectable } from '@nestjs/common';

import { Database } from '@shared/infra/db/Database';
import { ITripClosingRepository } from '@travel/domain/repository';

const DEFAULT_IOF_BP = 350;

@Injectable()
export class TripClosingRepository implements ITripClosingRepository {
  constructor(private readonly db: Database) {}

  async getIofBp(userId: string): Promise<number> {
    const row = await this.db.client.tripClosingPreference.findUnique({
      select: { iof_bp: true },
      where: { user_id: userId },
    });

    return row?.iof_bp ?? DEFAULT_IOF_BP;
  }

  async setIofBp(userId: string, iofBp: number): Promise<void> {
    await this.db.client.tripClosingPreference.upsert({
      create: { iof_bp: iofBp, user_id: userId },
      update: { iof_bp: iofBp },
      where: { user_id: userId },
    });
  }

  async syncClosedAt(tripId: string, shouldBeClosed: boolean): Promise<Date | null> {
    if (shouldBeClosed) {
      await this.db.client.trip.updateMany({
        data: { closed_at: new Date() },
        where: { closed_at: null, id: tripId },
      });
    } else {
      await this.db.client.trip.updateMany({
        data: { closed_at: null },
        where: { closed_at: { not: null }, id: tripId },
      });
    }

    const row = await this.db.client.trip.findUnique({
      select: { closed_at: true },
      where: { id: tripId },
    });

    return row?.closed_at ?? null;
  }
}
