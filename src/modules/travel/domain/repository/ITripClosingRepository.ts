// Spec 163: the remembered IOF % of a user and the `closed_at` of a trip.
export interface ITripClosingRepository {
  // Basis points; 350 (3.50%) when the user never saved one.
  getIofBp(userId: string): Promise<number>;
  setIofBp(userId: string, iofBp: number): Promise<void>;
  // FR 20: ONE conditional update (set while null, clear while set) and the value that is stored afterwards.
  syncClosedAt(tripId: string, shouldBeClosed: boolean): Promise<Date | null>;
}
