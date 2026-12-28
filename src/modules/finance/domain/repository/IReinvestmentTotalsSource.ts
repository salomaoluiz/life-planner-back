import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface ReinvestmentMonthTotal {
  missingFxCount: number;
  month: string;
  totalCents: number;
}

// Spec 165 FR 11: finance knows this port only; the API layer binds it to the investment module (modules never
// import each other). Without a source bound the preview reads zero.
export type IReinvestmentTotalsSource = {
  // Spec 172 FR 6: what the owner's assets are planned to pay in the months (incomes not received, series occurrences
  // and pending suggestions), BRL cents; `today` dates the FX read and the series projections.
  getPlannedTotals(params: {
    months: string[];
    owner: OwnerType;
    ownerId: string;
    today: string;
  }): Promise<ReinvestmentMonthTotal[]>;
  getTotals(params: {
    months: string[];
    owner: OwnerType;
    ownerId: string;
  }): Promise<ReinvestmentMonthTotal[]>;
};

export const REINVESTMENT_TOTALS_SOURCE = 'IReinvestmentTotalsSource';
