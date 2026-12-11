import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  NewPackingTemplate,
  PackingTemplateItem,
  TripPackingTemplateEntity,
  TripPackingTemplateSummary,
} from '@travel/domain/entity/TripPackingTemplateEntity';

export interface ITripPackingTemplateRepository {
  countByOwner(owner: OwnerRef): Promise<number>;
  create(template: NewPackingTemplate): Promise<TripPackingTemplateEntity>;
  deleteById(id: string): Promise<void>;
  deleteByOwner(owner: OwnerRef): Promise<number>;
  findById(id: string): Promise<null | TripPackingTemplateEntity>;
  findByNameKey(owner: OwnerRef, nameKey: string): Promise<null | TripPackingTemplateEntity>;
  // ONE read with the item counts grouped.
  listSummaries(owners: OwnerRef[]): Promise<TripPackingTemplateSummary[]>;
  // Rewrites the name and the whole item list in one transaction.
  replace(
    id: string,
    changes: { items?: PackingTemplateItem[]; name?: string; nameKey?: string },
  ): Promise<TripPackingTemplateEntity>;
}

type OwnerRef = { owner: OwnerType; ownerId: string };
