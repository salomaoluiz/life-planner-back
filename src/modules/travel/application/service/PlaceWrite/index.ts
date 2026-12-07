import { ConflictException } from '@nestjs/common';

import { tripRefusal } from '@travel/application/service/TripAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { PlaceCost, TripPlaceEntity, TripPlaceWrite } from '@travel/domain/entity/TripPlaceEntity';
import { MAX_PLACE_CATEGORIES, TripPlacePriority } from '@travel/domain/enum';
import { ITripPlaceCategoryRepository } from '@travel/domain/repository';
import { presetByKey, PresetLanguage } from '@travel/domain/service/PlaceCategoryPresets';
import { placeNameKey } from '@travel/domain/service/PlaceNameKey';
import {
  isCostCurrencyAllowed,
  isMapsUrlValid,
  normalizeOptional,
} from '@travel/domain/service/PlaceRules';

export interface PlaceFields {
  address?: null | string;
  cost?: null | PlaceCost;
  destinationId?: null | string;
  mapsUrl?: null | string;
  name?: string;
  notes?: null | string;
  openingHours?: null | string;
  priority?: TripPlacePriority;
}

// `undefined` keeps the stored value; `null` clears it.
function pick<T>(incoming: T | undefined, current: T): T {
  if (incoming === undefined) {
    return current;
  }

  return incoming;
}
function text(incoming: null | string | undefined, current: null | string | undefined) {
  if (incoming === undefined) {
    return current ?? null;
  }

  return normalizeOptional(incoming);
}

// Spec 149 FR 1, 4 to 6: merges the stored place (on update) with the fields sent and checks what changed. The
// category is resolved apart (`resolvePlaceCategory`) and passed in.
export function buildPlaceWrite(params: {
  base?: TripPlaceEntity;
  categoryId: null | string | undefined;
  fields: PlaceFields;
  trip: TripEntity;
}): TripPlaceWrite {
  const { base, fields, trip } = params;

  if (fields.destinationId && !trip.destinations.some((item) => item.id === fields.destinationId)) {
    throw tripRefusal('PLACE_DESTINATION_INVALID', 'The destination is not part of this trip');
  }
  if (fields.cost && !isCostCurrencyAllowed(fields.cost, trip.currency)) {
    throw tripRefusal(
      'PLACE_COST_CURRENCY_INVALID',
      'The cost currency must be BRL or the trip currency',
    );
  }

  const mapsUrl = normalizeOptional(fields.mapsUrl);

  if (fields.mapsUrl !== undefined && mapsUrl !== null && !isMapsUrlValid(mapsUrl)) {
    throw tripRefusal('MAPS_URL_INVALID', 'Use a Google Maps https link');
  }

  return {
    address: text(fields.address, base?.address),
    categoryId: pick(params.categoryId, base?.categoryId ?? null),
    cost: pick(fields.cost, base?.cost ?? null),
    destinationId: pick(fields.destinationId, base?.destinationId ?? null),
    mapsUrl: fields.mapsUrl === undefined ? (base?.mapsUrl ?? null) : mapsUrl,
    name: (fields.name ?? (base?.name as string)).trim().replace(/\s+/g, ' '),
    notes: text(fields.notes, base?.notes),
    openingHours: text(fields.openingHours, base?.openingHours),
    priority: fields.priority ?? base?.priority ?? TripPlacePriority.WANT,
  };
}

// FR 9 to 11: a category id must be the trip owner's (and not archived unless the place already has it); a suggestion
// key creates the category for the trip owner or reuses the one already there. `undefined` keeps the category.
export function categoryNameInUse(): ConflictException {
  return new ConflictException({
    code: 'PLACE_CATEGORY_NAME_IN_USE',
    message: 'There is already a category with this name',
    statusCode: 409,
  });
}
export async function resolvePlaceCategory(
  categories: ITripPlaceCategoryRepository,
  trip: Pick<TripEntity, 'owner' | 'ownerId'>,
  request: {
    categoryId?: null | string;
    categorySuggestionKey?: string;
    currentCategoryId?: null | string;
    language: PresetLanguage;
  },
): Promise<null | string | undefined> {
  const owner = { owner: trip.owner, ownerId: trip.ownerId };

  if (request.categoryId === null) {
    return null;
  }
  if (request.categoryId) {
    const category = await categories.findById(request.categoryId);

    if (!category || category.owner !== trip.owner || category.ownerId !== trip.ownerId) {
      throw tripRefusal('PLACE_CATEGORY_NOT_ALLOWED', 'This category cannot be used in this trip');
    }
    if (category.archived && category.id !== request.currentCategoryId) {
      throw tripRefusal('PLACE_CATEGORY_ARCHIVED', 'This category is archived');
    }

    return category.id;
  }
  if (!request.categorySuggestionKey) {
    return undefined;
  }

  const preset = presetByKey(request.categorySuggestionKey);

  if (!preset) {
    throw tripRefusal('PLACE_CATEGORY_NOT_ALLOWED', 'Unknown suggested category');
  }

  const name = preset.names[request.language];
  const existing =
    (await categories.findBySuggestionKey(owner, preset.key)) ??
    (await categories.findByNameKey(owner, placeNameKey(name)));

  if (existing) {
    if (existing.archived && existing.id !== request.currentCategoryId) {
      throw tripRefusal('PLACE_CATEGORY_ARCHIVED', 'This category is archived');
    }

    return existing.id;
  }
  if ((await categories.countByOwner(owner)) >= MAX_PLACE_CATEGORIES) {
    throw tripRefusal('PLACE_CATEGORIES_LIMIT', 'The limit of place categories was reached');
  }

  return (
    await categories.create({
      color: preset.color,
      icon: preset.icon,
      name,
      nameKey: placeNameKey(name),
      owner: trip.owner,
      ownerId: trip.ownerId,
      suggestionKey: preset.key,
    })
  ).id;
}
