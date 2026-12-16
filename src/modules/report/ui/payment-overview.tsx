import { Figure, Figures } from "@/components/figures";
import { francs } from "@/modules/report/model/reward";

export const PAYMENT_OVERVIEW_PATH = "/paiements/bilan";

export const paymentOverviewLabels = {
  paid: "Déjà payé",
  outstanding: "Reste à payer",
  ready: "Prêt à payer",
  pending: "En cours",
  uncertain: "À rapprocher",
  blocked: "Bloqué ou à autoriser",
} as const;

export type PaymentOverviewState = keyof typeof paymentOverviewLabels;

export type PaymentOverview = {
  totals: Record<PaymentOverviewState, number>;
  entries: {
    items: {
      id: string;
      reportId: string;
      reportReference: string;
      regime: "standard" | "exception";
      state: PaymentOverviewState | "closed";
      amount: number;
      paid: number;
      outstanding: number;
    }[];
    page: number;
    size: number;
    total: number;
  } | null;
};

export function PaymentOverviewFigures({ totals, filters = "", compact = false }: {
  totals: PaymentOverview["totals"];
  filters?: string;
  compact?: boolean;
}) {
  const states: PaymentOverviewState[] = compact ? ["paid", "outstanding", "uncertain"] : Object.keys(paymentOverviewLabels) as PaymentOverviewState[];
  return <Figures columns={3}>
    {states.map(state => {
      const params = new URLSearchParams(filters);
      params.set("state", state);
      return <Figure key={state} compact label={paymentOverviewLabels[state]}
        value={francs(totals[state])} href={`${PAYMENT_OVERVIEW_PATH}?${params}`} />;
    })}
  </Figures>;
}
