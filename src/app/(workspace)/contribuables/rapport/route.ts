import { readResponse } from "@/lib/api";

const headers = { "cache-control": "private, no-store, no-transform" };

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const nif = searchParams.get("nif")?.trim() ?? "";
  const name = searchParams.get("nom")?.trim() ?? "";
  if (Boolean(nif) === Boolean(name) || nif.length > 40 || [...name].length > 160) {
    return new Response("Sélectionnez une entreprise pour générer le rapport PDF.", { status: 400, headers });
  }
  try {
    const query = new URLSearchParams(nif ? { nif } : { name });
    const file = await readResponse(`/api/taxpayers/report.pdf?${query}`);
    if (!file.ok) await file.text();
    if (file.status === 401 || file.status === 403) {
      return new Response("Votre compte ne permet pas de télécharger ce rapport.", { status: file.status, headers });
    }
    if (file.status === 404) {
      return new Response("Aucune facture issue d’un signalement validé n’est disponible pour cette entreprise.", { status: 404, headers });
    }
    if (file.ok && file.body && file.headers.get("content-type") === "application/pdf") {
      return new Response(file.body, {
        headers: {
          ...headers,
          "content-type": "application/pdf",
          "content-disposition": file.headers.get("content-disposition") ?? 'attachment; filename="dossier-contribuable.pdf"',
        },
      });
    }
  } catch {
    return new Response("Le rapport PDF est temporairement indisponible.", { status: 502, headers });
  }
  return new Response("Le rapport PDF est temporairement indisponible.", { status: 503, headers });
}
