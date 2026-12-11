import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripChecklistGroup } from '@travel/domain/enum';

export interface NewChecklistTemplate {
  createdBy: null | string;
  items: TemplateItem[];
  name: string;
  nameKey: string;
  owner: OwnerType;
  ownerId: string;
}
export interface TemplateItem {
  daysBefore: null | number;
  group: TripChecklistGroup;
  notes: null | string;
  perTraveler: boolean;
  title: string;
}
export interface TripChecklistTemplateEntity {
  id: string;
  items: TemplateItem[];
  name: string;
  nameKey: string;
  owner: OwnerType;
  ownerId: string;
}
export interface TripChecklistTemplateSummary {
  id: string;
  itemCount: number;
  name: string;
  nameKey: string;
  owner: OwnerType;
  ownerId: string;
}
