import { OwnerType, Prisma } from '@db/client';

export interface ITripChecklistTemplateDatasource {
  countByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  create(data: Prisma.TripChecklistTemplateUncheckedCreateInput): Promise<TripChecklistTemplateRow>;
  deleteById(id: string): Promise<void>;
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  findById(id: string): Promise<null | TripChecklistTemplateRow>;
  findByNameKey(
    owner: OwnerType,
    ownerId: string,
    nameKey: string,
  ): Promise<null | TripChecklistTemplateRow>;
  listSummaries(
    owners: { owner: OwnerType; ownerId: string }[],
  ): Promise<TripChecklistTemplateSummaryRow[]>;
  replace(
    id: string,
    data: { items?: TripChecklistTemplateItemData[]; name?: string; name_key?: string },
  ): Promise<TripChecklistTemplateRow>;
}
export type TripChecklistTemplateItemData = Omit<
  TripChecklistTemplateItemRow,
  'id' | 'template_id'
>;
export type TripChecklistTemplateItemRow = Prisma.TripChecklistTemplateItemGetPayload<object>;
export type TripChecklistTemplateRow = Prisma.TripChecklistTemplateGetPayload<{
  include: { items: true };
}>;
export interface TripChecklistTemplateSummaryRow {
  id: string;
  itemCount: number;
  name: string;
  name_key: string;
  owner: OwnerType;
  owner_id: string;
}
