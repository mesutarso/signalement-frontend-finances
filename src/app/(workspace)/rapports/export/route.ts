import { readResponse } from "@/lib/api";
import { operationalReportQuery } from "@/modules/report/model/operational-report";

const headers = { "cache-control": "private, no-store" };

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = operationalReportQuery(key => params.get(key));
  try {
    const file = await readResponse(`/api/operational-reports/export?${query}`);
    if (!file.ok || !file.body) {
      await file.body?.cancel();
      return new Response(null, { status: file.ok ? 502 : file.status, headers });
    }
    return new Response(file.body, {
      headers: {
        ...headers,
        "content-type": file.headers.get("content-type") ?? "text/csv;charset=UTF-8",
        "content-disposition": 'attachment; filename="rapport-signalements.csv"',
      },
    });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
