export enum DiscardValueSources {
  ITEM_LAST = 'ITEM_LAST',
  LOT = 'LOT',
  NONE = 'NONE',
}
export enum StockMovementReasons {
  EXPIRED = 'EXPIRED',
  MANUAL = 'MANUAL',
  OTHER = 'OTHER',
  PURCHASE = 'PURCHASE',
  ROUTINE = 'ROUTINE',
  SPOILED = 'SPOILED',
}
export enum StockMovementTypes {
  ADJUST = 'ADJUST',
  CONSUME = 'CONSUME',
  DISCARD = 'DISCARD',
  ENTRY = 'ENTRY',
  INITIAL = 'INITIAL',
  OPEN = 'OPEN',
}

interface IStockMovementEntity {
  createdAt: Date;
  id: string;
  itemId: string;
  lotId: string;
  // Signed delta; OPEN records the opened quantity.
  quantity: number;
  type: StockMovementTypes;
  // Optional properties
  brandId?: string;
  currency?: string;
  gestureId?: string;
  note?: string;
  reason?: StockMovementReasons;
  routineMarkId?: string;
  routineTaskId?: string;
  unitPriceCents?: number;
  userId?: string;
  valueCents?: number;
  valueSource?: DiscardValueSources;
}

class StockMovementEntity {
  brandId?: string;
  createdAt: Date;
  currency?: string;
  gestureId?: string;
  id: string;
  itemId: string;
  lotId: string;
  note?: string;
  quantity: number;
  reason?: StockMovementReasons;
  routineMarkId?: string;
  routineTaskId?: string;
  type: StockMovementTypes;
  unitPriceCents?: number;
  userId?: string;
  valueCents?: number;
  valueSource?: DiscardValueSources;

  constructor(params: IStockMovementEntity) {
    this.brandId = params.brandId;
    this.createdAt = params.createdAt;
    this.currency = params.currency;
    this.unitPriceCents = params.unitPriceCents;
    this.valueCents = params.valueCents;
    this.valueSource = params.valueSource;
    this.gestureId = params.gestureId;
    this.id = params.id;
    this.itemId = params.itemId;
    this.lotId = params.lotId;
    this.note = params.note;
    this.routineMarkId = params.routineMarkId;
    this.routineTaskId = params.routineTaskId;
    this.quantity = params.quantity;
    this.reason = params.reason;
    this.type = params.type;
    this.userId = params.userId;
  }
}

export default StockMovementEntity;
