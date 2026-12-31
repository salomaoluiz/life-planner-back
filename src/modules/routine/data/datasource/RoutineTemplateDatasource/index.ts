import { Injectable } from '@nestjs/common';

import { OwnerType, Prisma } from '@db/client';
import { templateTaskData } from '@routine/data/datasource/mapper/RoutineTemplateMapper';
import {
  IRoutineTemplateDatasource,
  TemplateListRow,
  TemplateRow,
  TemplateTaskRow,
} from '@routine/data/repository/datasource/IRoutineTemplateDatasource';
import { RoutineTemplateTaskEntity } from '@routine/domain/entity/RoutineTemplateEntity';
import { RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { TemplateWrite } from '@routine/domain/repository';
import { Database } from '@shared/infra/db/Database';

function nameTaken(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    return new RoutineError(
      RoutineErrorCode.ROUTINE_TEMPLATE_NAME_TAKEN,
      'A template with this name exists',
    );
  }

  return error;
}

@Injectable()
export class RoutineTemplateDatasource implements IRoutineTemplateDatasource {
  constructor(private readonly db: Database) {}

  async countByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    return this.db.client.routineTemplate.count({ where: { owner, owner_id: ownerId } });
  }

  // The template and its tasks in one transaction (the unique name key answers a concurrent twin).
  async create(
    write: TemplateWrite,
    tasks: RoutineTemplateTaskEntity[],
    creatorId: string,
  ): Promise<TemplateRow> {
    try {
      return await this.db.client.$transaction(async (tx) => {
        const template = await tx.routineTemplate.create({
          data: {
            color: write.color,
            creator_id: creatorId,
            description: write.description,
            icon: write.icon,
            name: write.name,
            owner: write.owner,
            owner_id: write.ownerId,
          },
        });

        await tx.routineTemplateTask.createMany({ data: templateTaskData(tasks, template.id) });

        return template;
      });
    } catch (error) {
      throw nameTaken(error);
    }
  }

  async delete(id: string): Promise<void> {
    await this.db.client.routineTemplate.delete({ where: { id } });
  }

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    const result = await this.db.client.routineTemplate.deleteMany({
      where: { owner, owner_id: ownerId },
    });

    return result.count;
  }

  async existsName(
    owner: OwnerType,
    ownerId: string,
    name: string,
    exceptId?: string,
  ): Promise<boolean> {
    const rows = await this.db.client.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "routine_templates"
      WHERE "owner" = ${owner}::"OwnerType" AND "owner_id" = ${ownerId}
        AND lower(immutable_unaccent("name")) = lower(immutable_unaccent(${name}::text))
        AND (${exceptId ?? null}::text IS NULL OR "id" <> ${exceptId ?? null}::text)
      LIMIT 1`;

    return rows.length > 0;
  }

  async findById(id: string): Promise<null | TemplateRow> {
    return this.db.client.routineTemplate.findUnique({ where: { id } });
  }

  async findWithTasks(
    id: string,
  ): Promise<{ tasks: TemplateTaskRow[]; template: TemplateRow } | null> {
    const row = await this.db.client.routineTemplate.findUnique({
      include: { tasks: { orderBy: { position: 'asc' } } },
      where: { id },
    });

    if (!row) {
      return null;
    }

    const { tasks, ...template } = row;

    return { tasks, template };
  }

  // ONE read: the templates of every owner with their task count and first 3 task names (by position), ordered by name key then id.
  async listByOwners(owners: { owner: OwnerType; ownerId: string }[]): Promise<TemplateListRow[]> {
    if (owners.length === 0) {
      return [];
    }

    const filter = Prisma.join(
      owners.map(
        (access) =>
          Prisma.sql`(t."owner" = ${access.owner}::"OwnerType" AND t."owner_id" = ${access.ownerId})`,
      ),
      ' OR ',
    );

    return this.db.client.$queryRaw<TemplateListRow[]>`
      SELECT t.*,
        (SELECT count(*)::int FROM "routine_template_tasks" k WHERE k."template_id" = t."id") AS task_count,
        (SELECT coalesce(array_agg(n."name" ORDER BY n."position"), '{}'::text[])
          FROM (SELECT k."name", k."position" FROM "routine_template_tasks" k
            WHERE k."template_id" = t."id" ORDER BY k."position" LIMIT 3) n) AS task_preview
      FROM "routine_templates" t
      WHERE ${filter}
      ORDER BY lower(immutable_unaccent(t."name")), t."id"`;
  }

  // The nested `{ create, deleteMany }` of Prisma runs the delete AFTER the create: delete first, then insert.
  async replaceTasks(
    id: string,
    input: { color: string; icon: string; tasks: RoutineTemplateTaskEntity[] },
  ): Promise<TemplateRow> {
    return this.db.client.$transaction(async (tx) => {
      await tx.routineTemplateTask.deleteMany({ where: { template_id: id } });
      await tx.routineTemplateTask.createMany({ data: templateTaskData(input.tasks, id) });

      return tx.routineTemplate.update({
        data: { color: input.color, icon: input.icon },
        where: { id },
      });
    });
  }

  async update(
    id: string,
    input: { description?: null | string; name?: string },
  ): Promise<TemplateRow> {
    try {
      return await this.db.client.routineTemplate.update({
        data: {
          ...(input.name === undefined ? {} : { name: input.name }),
          ...(input.description === undefined ? {} : { description: input.description }),
        },
        where: { id },
      });
    } catch (error) {
      throw nameTaken(error);
    }
  }
}
