import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import {
  ITripSettlementDatasource,
  SettlementData,
  SettlementRow,
} from '@travel/data/repository/datasource/ITripSettlementDatasource';

@Injectable()
export class TripSettlementDatasource implements ITripSettlementDatasource {
  constructor(private readonly db: Database) {}

  async count(tripId: string): Promise<number> {
    return this.db.client.tripSettlement.count({ where: { trip_id: tripId } });
  }

  async countByTravelers(tripId: string, travelerIds: string[]): Promise<Map<string, number>> {
    const rows = await this.db.client.tripSettlement.findMany({
      select: { from_traveler_ids: true, to_traveler_ids: true },
      where: {
        OR: [
          { from_traveler_ids: { hasSome: travelerIds } },
          { to_traveler_ids: { hasSome: travelerIds } },
        ],
        trip_id: tripId,
      },
    });
    const counts = new Map<string, number>();

    for (const row of rows) {
      for (const id of new Set([...row.from_traveler_ids, ...row.to_traveler_ids])) {
        if (travelerIds.includes(id)) {
          counts.set(id, (counts.get(id) ?? 0) + 1);
        }
      }
    }

    return counts;
  }

  async create(tripId: string, data: SettlementData, userId: string): Promise<SettlementRow> {
    return this.db.client.tripSettlement.create({
      data: { ...data, created_by: userId, trip_id: tripId, updated_by: userId },
    });
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.db.client.tripSettlement.deleteMany({ where: { id } });

    return result.count > 0;
  }

  async find(id: string): Promise<null | SettlementRow> {
    return this.db.client.tripSettlement.findUnique({ where: { id } });
  }

  async findAll(tripId: string): Promise<SettlementRow[]> {
    return this.db.client.tripSettlement.findMany({
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      where: { trip_id: tripId },
    });
  }

  async findByTransaction(transactionId: string): Promise<null | SettlementRow> {
    return this.db.client.tripSettlement.findFirst({ where: { transaction_id: transactionId } });
  }

  async list(
    tripId: string,
    params: { cursor?: string; limit: number; travelerId?: string },
  ): Promise<SettlementRow[]> {
    const where: Prisma.TripSettlementWhereInput[] = [{ trip_id: tripId }];

    if (params.travelerId) {
      where.push({
        OR: [
          { from_traveler_ids: { has: params.travelerId } },
          { to_traveler_ids: { has: params.travelerId } },
        ],
      });
    }
    if (params.cursor) {
      const [date, id] = params.cursor.split('|');
      const day = new Date(`${date}T00:00:00.000Z`);

      where.push({ OR: [{ date: { lt: day } }, { date: day, id: { lt: id } }] });
    }

    return this.db.client.tripSettlement.findMany({
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      take: params.limit,
      where: { AND: where },
    });
  }

  async update(id: string, data: SettlementData, userId: string): Promise<SettlementRow> {
    return this.db.client.tripSettlement.update({
      data: { ...data, updated_by: userId },
      where: { id },
    });
  }
}
