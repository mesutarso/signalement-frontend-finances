import { readJson } from "@/lib/api";
import type { ReviewSession } from "@/modules/report/model/review-queue";

export async function reviewSessions(ids: string[]) {
  if (!ids.length) return new Map<string, ReviewSession>();
  const params = new URLSearchParams({ ids: ids.join(",") });
  const sessions = await readJson<ReviewSession[]>(`/api/review-queue?${params}`);
  return new Map(sessions.map(session => [session.reportId, session]));
}
