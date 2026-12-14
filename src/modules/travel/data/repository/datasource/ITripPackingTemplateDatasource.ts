import { OwnerType, Prisma } from '@db/client';

export interface ITripPackingTemplateDatasource {
  countByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  create(data: Prisma.TripPackingTemplateUncheckedCreateInput): Promise<TripPackingTemplateRow>;
  deleteById(id: string): Promise<void>;
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  findById(id: string): Promise<null | TripPackingTemplateRow>;
  findByNameKey(
    owner: OwnerType,
    ownerId: string,
    nameKey: string,
  ): Promise<null | TripPackingTemplateRow>;
  listSummaries(
    owners: { owner: OwnerType; ownerId: string }[],
  ): Promise<TripPackingTemplateSummaryRow[]>;
  replace(
    id: string,
    data: { items?: TripPackingTemplateItemData[]; name?: string; name_key?: string },
  ): Promise<TripPackingTemplateRow>;
}
export type TripPackingTemplateItemData = Omit<TripPackingTemplateItemRow, 'id' | 'template_id'>;
export type TripPackingTemplateItemRow = Prisma.TripPackingTemplateItemGetPayload<object>;
export type TripPackingTemplateRow = Prisma.TripPackingTemplateGetPayload<{
  include: { items: true };
}>;
export interface TripPackingTemplateSummaryRow {
  categoryCount: number;
  id: string;
  itemCount: number;
  name: string;
  name_key: string;
  owner: OwnerType;
  owner_id: string;
}
