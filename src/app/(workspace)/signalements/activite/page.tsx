import Link from "next/link";
import { TablePagination } from "@/components/table-pagination";
import { pageIndex, type ListPage } from "@/modules/report/model/administration";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Page, PageHeader, PageSkeleton } from "@/components/page";
import { RefreshButton } from "@/components/refresh-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { readJson } from "@/lib/api";
import { can } from "@/modules/access/model/account";
import { readCurrentAccount } from "@/modules/access/queries/read-current-account";
import type { ReviewActivity } from "@/modules/report/model/review-queue";

type Props = PageProps<"/signalements/activite">;
const results = {
  active: "En cours", validated: "Validé", rejected: "Rejeté", expired: "Expiré",
  released: "Libéré par l’agent", forced: "Libéré par l’administrateur", analysis: "Nouvelle analyse",
};
type Treatment = {
  id: string; reportId: string; reference: string; agent: string; startedAt: string;
  endedAt: string | null; outcome: keyof typeof results; releasedBy: string | null;
};
const format = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Kinshasa" });

export default function ReviewActivityPage({ searchParams }: Props) {
  return <Suspense fallback={<PageSkeleton />}><Activity searchParams={searchParams} /></Suspense>;
}

function duration(seconds: number | null) {
  if (seconds === null) return "—";
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, "0")} s`;
}

async function Activity({ searchParams }: Pick<Props, "searchParams">) {
  const account = await readCurrentAccount();
  if (!account) redirect("/connexion");
  if (!can(account, "report.monitor")) redirect("/signalements");
  const page = pageIndex((await searchParams).page);
  const [rows, history] = await Promise.all([
    readJson<ReviewActivity[]>("/api/review-queue/activity"),
    readJson<ListPage<Treatment>>(`/api/review-queue/history?page=${page}`),
  ]);
  return <Page className="gap-6">
    <PageHeader title="Activité des agents" back={{ href: "/signalements", label: "Signalements" }}
      description="Depuis l’ouverture de la file commune, y compris les factures renvoyées. Le temps moyen couvre les dossiers validés ou rejetés."
      actions={<RefreshButton />} />
    <Table aria-label="Traitements par agent" className="tabular-nums">
      <TableHeader className="bg-accent">
        <TableRow>
          <TableHead>Agent</TableHead>
          {["En cours", "Validés", "Rejetés", "Temps moyen", "Libérés par l’agent", "Expirés", "Libérés par l’admin"].map(label =>
            <TableHead key={label} className="text-right">{label}</TableHead>)}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(row => <TableRow key={row.agent} className="text-right">
          <TableCell className="text-left font-medium">{row.agent}</TableCell>
          <TableCell className="font-semibold text-primary">{row.active}</TableCell>
          <TableCell className="text-success">{row.validated}</TableCell>
          <TableCell className="text-destructive">{row.rejected}</TableCell>
          <TableCell>{duration(row.averageSeconds)}</TableCell>
          <TableCell>{row.released}</TableCell>
          <TableCell>{row.expired}</TableCell>
          <TableCell>{row.forced}</TableCell>
        </TableRow>)}
        {!rows.length && <TableRow><TableCell colSpan={8} className="py-8 text-center text-muted-foreground">Aucun traitement commencé.</TableCell></TableRow>}
      </TableBody>
    </Table>
    {history.total > 0 && <section className="grid min-w-0 gap-3">
      <h2 className="text-xl font-medium">Historique des traitements</h2>
      <Table aria-label="Historique des traitements">
        <TableHeader className="bg-accent">
          <TableRow>{["Dossier", "Agent", "Début", "Fin", "Résultat"].map(label => <TableHead key={label}>{label}</TableHead>)}</TableRow>
        </TableHeader>
        <TableBody>
          {history.items.map(item => <TableRow key={item.id}>
            <TableCell><Link className="font-medium text-primary underline" href={`/signalements/${item.reportId}`}>{item.reference || "Ouvrir le dossier"}</Link></TableCell>
            <TableCell>{item.agent}</TableCell>
            <TableCell>{format.format(new Date(item.startedAt))}</TableCell>
            <TableCell>{item.endedAt ? format.format(new Date(item.endedAt)) : "—"}</TableCell>
            <TableCell className={item.outcome === "active" ? "font-semibold text-primary" : undefined}>
              {item.outcome === "forced" && item.releasedBy ? `Libéré par ${item.releasedBy}` : results[item.outcome]}
            </TableCell>
          </TableRow>)}
        </TableBody>
      </Table>
      <TablePagination page={history.page} size={history.size} total={history.total} label="Pagination des traitements" />
    </section>}
  </Page>;
}
