interface IBrandEntity {
  barcodes: string[];
  createdAt: Date;
  id: string;
  isDefault: boolean;
  itemId: string;
  name: string;
  updatedAt: Date;
  // Optional properties
  archivedAt?: Date;
  description?: string;
  estimatedUnitPriceCents?: number;
  notes?: string;
  // Quantity in stock, only when the read loaded the lots (detail).
  quantity?: number;
}

// Spec 133: the level under the item that holds barcodes, price and price history; every lot belongs to one brand.
class BrandEntity {
  archivedAt?: Date;
  barcodes: string[];
  createdAt: Date;
  description?: string;
  estimatedUnitPriceCents?: number;
  id: string;
  isDefault: boolean;
  itemId: string;
  name: string;
  notes?: string;
  quantity?: number;
  updatedAt: Date;

  constructor(params: IBrandEntity) {
    this.archivedAt = params.archivedAt;
    this.barcodes = params.barcodes;
    this.createdAt = params.createdAt;
    this.description = params.description;
    this.estimatedUnitPriceCents = params.estimatedUnitPriceCents;
    this.id = params.id;
    this.isDefault = params.isDefault;
    this.itemId = params.itemId;
    this.name = params.name;
    this.notes = params.notes;
    this.quantity = params.quantity;
    this.updatedAt = params.updatedAt;
  }
}

export default BrandEntity;
