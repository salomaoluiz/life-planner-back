import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  NewChecklistTemplate,
  TemplateItem,
  TripChecklistTemplateEntity,
  TripChecklistTemplateSummary,
} from '@travel/domain/entity/TripChecklistTemplateEntity';

export interface ITripChecklistTemplateRepository {
  countByOwner(owner: OwnerRef): Promise<number>;
  create(template: NewChecklistTemplate): Promise<TripChecklistTemplateEntity>;
  deleteById(id: string): Promise<void>;
  deleteByOwner(owner: OwnerRef): Promise<number>;
  findById(id: string): Promise<null | TripChecklistTemplateEntity>;
  findByNameKey(owner: OwnerRef, nameKey: string): Promise<null | TripChecklistTemplateEntity>;
  // ONE read with the item counts grouped.
  listSummaries(owners: OwnerRef[]): Promise<TripChecklistTemplateSummary[]>;
  // Rewrites the name and the whole item list in one transaction.
  replace(
    id: string,
    changes: { items?: TemplateItem[]; name?: string; nameKey?: string },
  ): Promise<TripChecklistTemplateEntity>;
}

type OwnerRef = { owner: OwnerType; ownerId: string };
