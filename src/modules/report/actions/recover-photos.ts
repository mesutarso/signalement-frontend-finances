"use server";

import { refresh } from "next/cache";
import { writeJson } from "@/lib/api";
import { can } from "@/modules/access/model/account";
import { readCurrentAccount } from "@/modules/access/queries/read-current-account";

type Recovery = { added: number; complete: boolean; emptySource: boolean };

export async function recoverPhotos(reportId: string): Promise<string> {
  if (typeof reportId !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(reportId)
      || !can(await readCurrentAccount(), "report.analyze")) {
    return "Cette action n’est pas autorisée.";
  }
  const result = await writeJson<Recovery>(`/api/reports/${reportId}/photos/recover`, "POST").catch(() => null);
  if (!result || (!result.ok && result.status >= 500)) {
    return "Impossible de récupérer les photos pour le moment. Réessayez plus tard.";
  }
  if (!result.ok) {
    if (result.status === 409) refresh();
    return result.message;
  }
  refresh();
  if (!result.body) return "Impossible de confirmer la récupération des photos.";
  const { added, complete, emptySource } = result.body;
  if (emptySource) return "Aucune photo disponible pour ce signalement à la source.";
  if (!added) return complete ? "Toutes les photos sont déjà disponibles." : "Aucune nouvelle photo récupérée. Réessayez plus tard.";
  const summary = added === 1 ? "1 photo récupérée." : `${added} photos récupérées.`;
  return complete ? summary : summary + " Certaines photos restent indisponibles.";
}
