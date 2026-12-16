export type DeclarantReward = {
  reportId: string;
  name: string | null;
  phone: string | null;
  validated: number;
  due: number;
  amount: number;
  amounts: number[];
  pending: number;
  reserved: number;
  returned: number;
  duplicates: number;
  tested: number;
  blocker: string | null;
  version: string;
};

export type RewardReport = {
  id: string;
  reference: string;
  date: string;
  outcome: string;
  amount: number | null;
  state: string | null;
  reason: string | null;
};

export function francs(amount: number): string {
  const digits = String(Math.abs(amount));
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${grouped} FC`;
}

export function rewardStatusLabel(status: string): string {
  if (status === "proposed" || status === "approved") return "Validée";
  if (status === "returned") return "Renvoyée";
  if (status === "withdrawn") return "Retirée";
  return status;
}
