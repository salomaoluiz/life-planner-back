import BrandEntity from '@stock/domain/entity/BrandEntity';

export const DEFAULT_BRAND_NAME = 'Sem marca';

type Labelled = Pick<BrandEntity, 'description' | 'isDefault' | 'name'>;

// Spec 133 FR 2: "Italac · Integral 1 L"; the default brand shows "Sem marca".
export function activeBrands<T extends Pick<BrandEntity, 'archivedAt'>>(brands: T[]): T[] {
  return brands.filter((brand) => !brand.archivedAt);
}
export function brandLabel(brand: Labelled): string {
  if (brand.isDefault) {
    return DEFAULT_BRAND_NAME;
  }

  return brand.description ? `${brand.name} · ${brand.description}` : brand.name;
}

// FR 4: one active default brand without a barcode: the UI hides every brand part.
export function shouldHideBrands(brands: BrandEntity[]): boolean {
  const active = activeBrands(brands);

  return active.length === 1 && active[0].isDefault && active[0].barcodes.length === 0;
}

// FR 3: the last active brand cannot be archived, deleted or split.
export function canRemoveBrand(brands: BrandEntity[], brandId: string): boolean {
  const active = activeBrands(brands);

  return active.some((brand) => brand.id !== brandId);
}

// Two active brands of one item cannot share name + description (case-insensitive).
export function brandKey(brand: Pick<BrandEntity, 'description' | 'name'>): string {
  return `${brand.name.trim().toLowerCase()}|${(brand.description ?? '').trim().toLowerCase()}`;
}
export function hasDuplicateBrand(
  brands: BrandEntity[],
  candidate: Pick<BrandEntity, 'description' | 'name'>,
  exceptId?: string,
): boolean {
  return activeBrands(brands).some(
    (brand) => brand.id !== exceptId && brandKey(brand) === brandKey(candidate),
  );
}

// FR 13: the brand of the most recent ENTRY, else the only/first active brand.
export function preselectBrand(
  brands: BrandEntity[],
  lastEntryBrandId?: string,
): BrandEntity | undefined {
  const active = activeBrands(brands);

  return (
    active.find((brand) => brand.id === lastEntryBrandId) ??
    [...active].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0]
  );
}
