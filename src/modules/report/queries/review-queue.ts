import { readJson } from "@/lib/api";
import type { ReviewActivity, ReviewPeriod, ReviewSession } from "@/modules/report/model/review-queue";

export function reviewActivity(monitor: boolean, period: ReviewPeriod) {
  const path = monitor ? "/api/review-queue/activity" : "/api/review-queue/me/activity";
  return readJson<ReviewActivity[]>(`${path}?period=${period}`).catch(() => null);
}

export async function reviewSessions(ids: string[]) {
  if (!ids.length) return new Map<string, ReviewSession>();
  const params = new URLSearchParams({ ids: ids.join(",") });
  const sessions = await readJson<ReviewSession[]>(`/api/review-queue?${params}`);
  return new Map(sessions.map(session => [session.reportId, session]));
}
