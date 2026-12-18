import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface ReinvestmentMonthTotal {
  missingFxCount: number;
  month: string;
  totalCents: number;
}

// Spec 165 FR 11: finance knows this port only; the API layer binds it to the investment module (modules never
// import each other). Without a source bound the preview reads zero.
export type IReinvestmentTotalsSource = {
  getTotals(params: {
    months: string[];
    owner: OwnerType;
    ownerId: string;
  }): Promise<ReinvestmentMonthTotal[]>;
};

export const REINVESTMENT_TOTALS_SOURCE = 'IReinvestmentTotalsSource';
