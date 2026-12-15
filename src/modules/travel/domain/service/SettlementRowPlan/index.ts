import { TripSettlementFinanceMode } from '@travel/domain/enum';

export enum RowStep {
  CREATE_ROW = 'CREATE_ROW',
  DELETE_ROW = 'DELETE_ROW',
  LINK_ROW = 'LINK_ROW',
  RELEASE_ROW = 'RELEASE_ROW',
  UPDATE_ROW = 'UPDATE_ROW',
}

// Spec 160 FR 26 and 27: what an edit does to the finance row. The old row is cleaned up first (a CREATE row is
// deleted, a LINK row released), then the new one is written.
export function planRowSteps(input: {
  from: TripSettlementFinanceMode;
  sameLinkedRow: boolean;
  to: TripSettlementFinanceMode;
}): RowStep[] {
  const { CREATE, LINK, NONE } = TripSettlementFinanceMode;

  if (input.from === CREATE && input.to === CREATE) {
    return [RowStep.UPDATE_ROW];
  }
  if (input.from === LINK && input.to === LINK && input.sameLinkedRow) {
    return [];
  }

  const steps: RowStep[] = [];

  if (input.from === CREATE) {
    steps.push(RowStep.DELETE_ROW);
  }
  if (input.from === LINK) {
    steps.push(RowStep.RELEASE_ROW);
  }
  if (input.to === CREATE) {
    steps.push(RowStep.CREATE_ROW);
  }
  if (input.to === LINK) {
    steps.push(RowStep.LINK_ROW);
  }
  if (input.from === NONE && input.to === NONE) {
    return [];
  }

  return steps;
}
