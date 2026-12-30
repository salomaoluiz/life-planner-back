import { Injectable } from '@nestjs/common';

import { NotificationDevice, Prisma } from '@db/client';
import {
  DeviceStatusRow,
  DeviceUpsert,
  INotificationDeviceDatasource,
} from '@notification/data/repository/datasource/INotificationDeviceDatasource';
import { Database } from '@shared/infra/db/Database';

@Injectable()
export class NotificationDeviceDatasource implements INotificationDeviceDatasource {
  constructor(private readonly db: Database) {}

  async delete(id: string): Promise<void> {
    await this.db.client.notificationDevice.deleteMany({ where: { id } });
  }

  async deleteMany(ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }

    await this.db.client.notificationDevice.deleteMany({ where: { id: { in: ids } } });
  }

  async deleteStale(cutoff: Date): Promise<number> {
    const result = await this.db.client.notificationDevice.deleteMany({
      where: { last_seen_at: { lt: cutoff } },
    });

    return result.count;
  }

  // Spec 131 FR 8, one grouped statement over the deliveries of the devices. A delivery counts as unconfirmed once its
  // resends are over (`resend_count = 3`) and only if it went through the ladder: rows from before spec 131 were closed
  // with `resend_count = 3` too, but their `next_attempt_at` is older than `sent_at`, which a laddered row never has.
  async findById(id: string): Promise<NotificationDevice | null> {
    return this.db.client.notificationDevice.findUnique({ where: { id } });
  }

  async findByToken(token: string): Promise<NotificationDevice | null> {
    return this.db.client.notificationDevice.findUnique({ where: { token } });
  }

  async findByUser(userId: string): Promise<NotificationDevice[]> {
    return this.db.client.notificationDevice.findMany({
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      where: { user_id: userId },
    });
  }

  async findDeliveryStatus(deviceIds: string[]): Promise<DeviceStatusRow[]> {
    if (deviceIds.length === 0) {
      return [];
    }

    return this.db.client.$queryRaw<DeviceStatusRow[]>(Prisma.sql`
      WITH "last" AS (
        SELECT "device_id", max("delivered_at") AS "last_delivered_at"
        FROM "notification_deliveries" WHERE "device_id" = ANY(${deviceIds}::text[]) GROUP BY "device_id"
      )
      SELECT d."device_id", count(*)::int AS "total", l."last_delivered_at",
        min(n."created_at") FILTER (
          WHERE d."status" = 'SENT' AND d."resend_count" >= 3 AND d."next_attempt_at" >= d."sent_at"
            AND (l."last_delivered_at" IS NULL OR n."created_at" > l."last_delivered_at")
        ) AS "unconfirmed_since"
      FROM "notification_deliveries" d
      JOIN "notifications" n ON n."id" = d."notification_id"
      JOIN "last" l ON l."device_id" = d."device_id"
      WHERE d."device_id" = ANY(${deviceIds}::text[])
      GROUP BY d."device_id", l."last_delivered_at"
    `);
  }

  async findUserIdsWithDevice(userIds: string[]): Promise<string[]> {
    if (userIds.length === 0) {
      return [];
    }

    const rows = await this.db.client.notificationDevice.findMany({
      distinct: ['user_id'],
      select: { user_id: true },
      where: { enabled: true, user_id: { in: userIds } },
    });

    return rows.map((row) => row.user_id);
  }

  async touch(id: string, now: Date): Promise<void> {
    await this.db.client.notificationDevice.updateMany({
      data: { last_seen_at: now },
      where: { id },
    });
  }

  async update(
    id: string,
    data: { enabled?: boolean; name?: string },
  ): Promise<NotificationDevice> {
    return this.db.client.notificationDevice.update({ data, where: { id } });
  }

  async upsert(data: DeviceUpsert, now: Date): Promise<NotificationDevice> {
    return this.db.client.notificationDevice.upsert({
      create: { ...data, last_seen_at: now },
      update: { ...data, last_seen_at: now },
      where: { token: data.token },
    });
  }
}
