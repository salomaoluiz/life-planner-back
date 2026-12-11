import { TripChecklistGroup } from '@travel/domain/enum';

export interface ChecklistItemChanges {
  daysBefore?: null | number;
  group?: TripChecklistGroup;
  notes?: null | string;
  title?: string;
  titleKey?: string;
  travelerId?: null | string;
}
export interface HomeChecklistCounts {
  done: number;
  late: number;
  nextDue: null | string;
  total: number;
}
export interface NewChecklistItem {
  daysBefore: null | number;
  group: TripChecklistGroup;
  notes: null | string;
  title: string;
  titleKey: string;
  travelerId: null | string;
}
export interface TripChecklistItemEntity extends NewChecklistItem {
  createdAt: Date;
  createdBy: null | string;
  doneAt: Date | null;
  doneBy: null | string;
  id: string;
  tripId: string;
}
