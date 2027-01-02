export interface PointsBalance {
  // `earned - spent(CONFIRMED)`; negative when a task was undone after a reward.
  available: number;
  balance: number;
  reserved: number;
}

// Spec 189 FR 10: `balance = earned - spent`, `reserved = sum of REQUESTED`, `available = balance - reserved`. Any of them may be negative.
export function balanceOf(input: {
  earned: number;
  reserved: number;
  spent: number;
}): PointsBalance {
  const balance = input.earned - input.spent;

  return { available: balance - input.reserved, balance, reserved: input.reserved };
}
