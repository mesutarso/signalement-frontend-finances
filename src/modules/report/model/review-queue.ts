export type ReviewSession = {
  id: string;
  reportId: string;
  agent: string;
  mine: boolean;
  elapsed: number;
  remaining: number;
};

export type ReviewActivity = {
  agent: string;
  active: number;
  validated: number;
  rejected: number;
  released: number;
  expired: number;
  forced: number;
  averageSeconds: number | null;
};
