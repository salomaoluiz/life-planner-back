import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { PackingQuantityMode } from '@travel/domain/enum';

export interface NewPackingTemplate {
  createdBy: null | string;
  items: PackingTemplateItem[];
  name: string;
  nameKey: string;
  owner: OwnerType;
  ownerId: string;
}
export interface PackingTemplateItem {
  category: string;
  name: string;
  notes: null | string;
  perTraveler: boolean;
  quantity: null | number;
  quantityMax: null | number;
  quantityMode: PackingQuantityMode;
}
export interface TripPackingTemplateEntity {
  id: string;
  items: PackingTemplateItem[];
  name: string;
  nameKey: string;
  owner: OwnerType;
  ownerId: string;
}
export interface TripPackingTemplateSummary {
  categoryCount: number;
  id: string;
  itemCount: number;
  name: string;
  nameKey: string;
  owner: OwnerType;
  ownerId: string;
}
