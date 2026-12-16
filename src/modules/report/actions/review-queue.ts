"use server";

import { writeJson } from "@/lib/api";
import { can } from "@/modules/access/model/account";
import { readCurrentAccount } from "@/modules/access/queries/read-current-account";
import type { ReviewSession } from "@/modules/report/model/review-queue";

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const denied = { ok: false, message: "Cette action n’est pas autorisée." } as const;
const unavailable = { ok: false, message: "Impossible de joindre le serveur. Actualisez le dossier." } as const;

export async function startReview(id: string | null, returned: boolean) {
  if (!can(await readCurrentAccount(), "report.review") || (id !== null && !uuid.test(id))) return denied;
  const params = new URLSearchParams({ returned: String(returned) });
  if (id) params.set("reportId", id);
  return writeJson<ReviewSession>(`/api/review-queue/start?${params}`, "POST").catch(() => unavailable);
}

export async function updateReview(id: string, action: "renew" | "release") {
  if (!uuid.test(id) || !["release", "renew"].includes(action) || !can(await readCurrentAccount(), "report.review")) return denied;
  return writeJson(`/api/review-queue/${id}/${action}`, "POST").catch(() => unavailable);
}
