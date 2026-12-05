import {
  applyDecorators,
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  SetMetadata,
  Type,
  UseInterceptors,
} from '@nestjs/common';
import { ModuleRef, Reflector } from '@nestjs/core';

import { ReadActivityGroupUseCase } from '@activity/application/use-case/ReadActivityGroupUseCase';
import { ReadActivitySnapshotUseCase } from '@activity/application/use-case/ReadActivitySnapshotUseCase';
import { RecordActivityUseCase } from '@activity/application/use-case/RecordActivityUseCase';
import { ActivitySnapshot } from '@activity/domain/entity/ActivitySnapshot';
import { ActivityAction, ActivityEntityType, ActivityGroupKind } from '@activity/domain/enum';
import { diffItems } from '@activity/domain/service/ActivityItemsDiff';
import { Database } from '@shared/infra/db/Database';
import {
  fromPromise,
  HttpRequest,
  HttpResponse,
  lastValueFrom,
} from '@shared/infra/http/request-context';
import { JwtPayload } from '@shared/infra/jwt/types';
import { FindUserByIdUseCase } from '@user/application/use-case/FindUserByIdUseCase';

export const ACTIVITY_METADATA = 'activity:descriptor';

export interface ActivityContext {
  body: unknown;
  params: Record<string, string>;
  query: Record<string, unknown>;
  // When the request started (rows it creates are stamped after it).
  startedAt: Date;
  // `undefined` while the "before" snapshot is read.
  response: unknown;
  userId: string;
}
export interface ActivitySnapshots {
  after: ActivitySnapshot | null;
  before: ActivitySnapshot | null;
}

// Spec 127: what one write route records. See the plan, Task 5.
export interface ActivityDescriptor {
  // What the request does to the item (decides what is read); the entry records `entryAction` when it differs.
  action: ActivityAction;
  entityType: ActivityEntityType;
  // A function when the same route creates or updates (spec 146: the first `PUT` of a budget is a CREATE).
  entryAction?:
    | ((context: ActivityContext, snapshots: ActivitySnapshots) => ActivityAction)
    | ActivityAction;
  extra?: (context: ActivityContext, snapshots: ActivitySnapshots) => Record<string, unknown>;
  // Id handed to the reader (before and after). Default: `:id` of the route, else `response.id`.
  idFrom?: (context: ActivityContext, before: ActivitySnapshot | null) => string | undefined;
  // A request that writes several rows (FR 3): the rows are read before and after, the changed ones are the items.
  // Returning `undefined` makes it a single-item entry (for example scope ONLY_THIS).
  group?: (
    context: ActivityContext,
    before: ActivitySnapshot | null,
  ) => { id: string | undefined; kind: ActivityGroupKind } | undefined;
  // The route did not write (dry run, nothing created): the request records nothing.
  skipWhen?: (context: ActivityContext, before: ActivitySnapshot | null) => boolean;
}

// Method decorator: the route runs inside one transaction with its history entry (FR 1).
export function RecordsActivity(descriptor: ActivityDescriptor) {
  return applyDecorators(
    SetMetadata(ACTIVITY_METADATA, descriptor),
    UseInterceptors(ActivityRecorderInterceptor),
  );
}

// A route whose status depends on the body writes it itself (`@Res()`); it returns this instead, so the response goes
// out only after the transaction (write + history entry) has committed.
interface ActivityBefore {
  items: Awaited<ReturnType<ReadActivityGroupUseCase['execute']>>;
  snapshot: ActivitySnapshot | null;
  startedAt: Date;
}

export class DeferredJson {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {}
}

function defaultId(context: ActivityContext): string | undefined {
  return context.params.id ?? (context.response as { id?: string } | undefined)?.id;
}

@Injectable()
export class ActivityRecorderInterceptor implements NestInterceptor {
  // The collaborators are resolved when a decorated route runs (not when its module is built): a controller only
  // needs `Reflector` and `ModuleRef`, which Nest always provides, and the app wires the rest once (`ActivityModule`).
  constructor(
    private readonly reflector: Reflector,
    private readonly moduleRef: ModuleRef,
  ) {}

  private baseOf(request: HttpRequest & JwtPayload, startedAt: Date) {
    return {
      body: request.body as unknown,
      params: request.params as Record<string, string>,
      query: request.query as Record<string, unknown>,
      startedAt,
      userId: request.user.id,
    };
  }

  private get<T>(token: Type<T>): T {
    return this.moduleRef.get(token, { strict: false });
  }

  intercept(context: ExecutionContext, next: CallHandler) {
    const descriptor = this.reflector.get<ActivityDescriptor | undefined>(
      ACTIVITY_METADATA,
      context.getHandler(),
    );

    if (!descriptor) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<HttpRequest & JwtPayload>();

    const response = context.switchToHttp().getResponse<HttpResponse>();

    return fromPromise(async () => {
      // The actor's name is read before the transaction opens: it is not part of what the request writes.
      const user = await this.get(FindUserByIdUseCase).execute({ id: request.user.id });
      // The "before" reads take no lock and need no atomicity with the write: they run before the transaction opens, so
      // the locks the write takes are held for fewer statements (specs 085/086 keep their transaction budgets).
      const before = await this.readBefore(descriptor, request);
      const result = await this.get(Database).runInTransaction(async () =>
        this.record(descriptor, request, next, { id: user.id, name: user.name }, before),
      );

      if (result instanceof DeferredJson) {
        response.status(result.status).json(result.body);

        return undefined;
      }

      return result;
    });
  }

  private async read(
    entityType: ActivityEntityType,
    id: string | undefined,
  ): Promise<ActivitySnapshot | null> {
    return id === undefined
      ? null
      : this.get(ReadActivitySnapshotUseCase).execute({ entityType, id });
  }

  private async readAfter(
    descriptor: ActivityDescriptor,
    context: ActivityContext,
    before: ActivitySnapshot | null,
    idFrom: NonNullable<ActivityDescriptor['idFrom']>,
  ): Promise<ActivitySnapshot | null> {
    if (descriptor.action === ActivityAction.DELETE) {
      return null;
    }

    return this.read(descriptor.entityType, idFrom(context, before));
  }

  private async readGroup(
    descriptor: ActivityDescriptor,
    context: ActivityContext,
    before: ActivitySnapshot | null,
  ) {
    const group = descriptor.group?.(context, before);

    return group?.id === undefined
      ? []
      : this.get(ReadActivityGroupUseCase).execute({ id: group.id, kind: group.kind });
  }

  // The item and the rows of the group as they are before the request writes.
  private async readBefore(
    descriptor: ActivityDescriptor,
    request: HttpRequest & JwtPayload,
  ): Promise<ActivityBefore> {
    const startedAt = new Date();
    const beforeContext = { ...this.baseOf(request, startedAt), response: undefined };
    const idFrom = descriptor.idFrom ?? defaultId;
    const snapshot =
      descriptor.action === ActivityAction.CREATE
        ? null
        : await this.read(descriptor.entityType, idFrom(beforeContext, null));

    return {
      items: await this.readGroup(descriptor, beforeContext, snapshot),
      snapshot,
      startedAt,
    };
  }

  private async record(
    descriptor: ActivityDescriptor,
    request: HttpRequest & JwtPayload,
    next: CallHandler,
    actor: { id: string; name: string },
    read: ActivityBefore,
  ): Promise<unknown> {
    const base = this.baseOf(request, read.startedAt);
    const idFrom = descriptor.idFrom ?? defaultId;
    const before = read.snapshot;
    const beforeItems = read.items;
    const response = await lastValueFrom(next.handle());
    const after = { ...base, response };

    if (descriptor.skipWhen?.(after, before)) {
      return response;
    }

    const afterSnapshot = await this.readAfter(descriptor, after, before, idFrom);
    const items = diffItems(beforeItems, await this.readGroup(descriptor, after, before));
    const snapshots = { after: afterSnapshot, before };
    const entryAction =
      typeof descriptor.entryAction === 'function'
        ? descriptor.entryAction(after, snapshots)
        : descriptor.entryAction;
    await this.get(RecordActivityUseCase).execute({
      action: entryAction ?? descriptor.action,
      actor,
      after: afterSnapshot,
      batch: descriptor.group?.(after, before) !== undefined && items.length > 0,
      before,
      extra: descriptor.extra?.(after, snapshots),
      items,
    });

    return response;
  }
}
