export type ReviewSession = {
  id: string;
  reportId: string;
  agent: string;
  mine: boolean;
  elapsed: number;
  remaining: number;
};

export type ReviewActivity = {
  agentId: string;
  agent: string;
  active: number;
  validated: number;
  rejected: number;
  released: number;
  expired: number;
  forced: number;
  analysis: number;
  averageSeconds: number | null;
  latestActive: { reportId: string; reference: string | null; startedAt: string } | null;
};

export const REVIEW_PERIODS = {
  TODAY: "Aujourd’hui",
  WEEK: "Cette semaine",
  MONTH: "Ce mois",
  ALL: "Depuis le début",
} as const;
export type ReviewPeriod = keyof typeof REVIEW_PERIODS;

export function reviewTotals(rows: ReviewActivity[]) {
  let active = 0, agents = 0, validated = 0, rejected = 0;
  for (const row of rows) {
    active += row.active;
    if (row.active > 0) agents++;
    validated += row.validated;
    rejected += row.rejected;
  }
  return { active, agents, validated, rejected, treated: validated + rejected };
}
