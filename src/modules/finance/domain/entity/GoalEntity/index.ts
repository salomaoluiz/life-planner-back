import { GoalSourceKind, GoalSourceMode } from '@finance/domain/service/GoalSavings';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface GoalSourceEntity {
  accountId: null | string;
  assetId: null | string;
  // `SINCE_START` only: the paid balance stored when the source was added (cents).
  baseline: null | number;
  baselineAt: Date | null;
  cap: null | number;
  id: string;
  kind: GoalSourceKind;
  // Assets always count their whole value (`WHOLE_BALANCE`).
  mode: GoalSourceMode;
  position: number;
}

interface IGoalEntity {
  archivedAt?: Date | null;
  color?: null | string;
  createdAt: Date;
  createdBy?: null | string;
  currency?: string;
  // `YYYY-MM`
  deadlineMonth: string;
  icon?: null | string;
  id: string;
  itemDay: number;
  name: string;
  notes?: null | string;
  originAccountId?: null | string;
  owner: OwnerType;
  ownerId: string;
  sources: GoalSourceEntity[];
  target: number;
  updatedAt: Date;
}

// Spec 168 FR 1: the inputs of a goal. Saved, amount of the month and state are computed on read.
class GoalEntity {
  archivedAt: Date | null;
  color: null | string;
  createdAt: Date;
  createdBy: null | string;
  currency: string;
  deadlineMonth: string;
  icon: null | string;
  id: string;
  itemDay: number;
  name: string;
  notes: null | string;
  originAccountId: null | string;
  owner: OwnerType;
  ownerId: string;
  // In the order of the form (position): the first one is the destination of the monthly item.
  sources: GoalSourceEntity[];
  // Integer cents, > 0.
  target: number;
  updatedAt: Date;

  constructor(params: IGoalEntity) {
    this.archivedAt = params.archivedAt ?? null;
    this.color = params.color ?? null;
    this.createdAt = params.createdAt;
    this.createdBy = params.createdBy ?? null;
    this.currency = params.currency ?? 'BRL';
    this.deadlineMonth = params.deadlineMonth;
    this.icon = params.icon ?? null;
    this.id = params.id;
    this.itemDay = params.itemDay;
    this.name = params.name;
    this.notes = params.notes ?? null;
    this.originAccountId = params.originAccountId ?? null;
    this.owner = params.owner;
    this.ownerId = params.ownerId;
    this.sources = [...params.sources].sort((a, b) => a.position - b.position);
    this.target = params.target;
    this.updatedAt = params.updatedAt;
  }
}

export default GoalEntity;
