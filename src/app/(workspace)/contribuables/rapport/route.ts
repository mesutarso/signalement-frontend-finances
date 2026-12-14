import { readFile } from "@/lib/api";

const headers = { "cache-control": "private, no-store, no-transform" };

export async function GET(request: Request) {
  const nif = new URL(request.url).searchParams.get("nif")?.trim() ?? "";
  if (!nif || nif.length > 40) {
    return new Response("Un NIF valide est nécessaire pour générer le rapport PDF.", { status: 400, headers });
  }
  try {
    const file = await readFile(`/api/taxpayers/report.pdf?${new URLSearchParams({ nif })}`);
    if (file.status === 401 || file.status === 403) {
      await file.body?.cancel();
      return new Response("Votre compte ne permet pas de télécharger ce rapport.", { status: file.status, headers });
    }
    if (file.status === 404) {
      await file.body?.cancel();
      return new Response("Aucune facture issue d’un signalement validé n’est disponible pour ce NIF.", { status: 404, headers });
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
    await file.body?.cancel();
  } catch {
    return new Response("Le rapport PDF est temporairement indisponible.", { status: 502, headers });
  }
  return new Response("Le rapport PDF est temporairement indisponible.", { status: 503, headers });
}
