import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Figure, Figures } from "@/components/figures";
import { LedgerEmpty } from "@/components/ledger";
import { Page, PageHeader, PageSection, PageSkeleton } from "@/components/page";
import { RefreshButton } from "@/components/refresh-button";
import { TablePagination } from "@/components/table-pagination";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { readJson } from "@/lib/api";
import { can } from "@/modules/access/model/account";
import { readCurrentAccount } from "@/modules/access/queries/read-current-account";
import { pageIndex, type ListPage } from "@/modules/report/model/administration";
import { REVIEW_PERIODS, reviewTotals, type ReviewActivity, type ReviewPeriod } from "@/modules/report/model/review-queue";
import { reviewActivity } from "@/modules/report/queries/review-queue";

type Props = PageProps<"/signalements/activite">;
const path = "/signalements/activite";
const results = {
  active: "En cours", validated: "Validé", rejected: "Rejeté", expired: "Expiré",
  released: "Libéré par l’agent", forced: "Libéré par l’administrateur", analysis: "Nouvelle analyse",
};
type Treatment = {
  id: string; reportId: string; reference: string | null; agent: string; startedAt: string;
  endedAt: string | null; outcome: keyof typeof results; releasedBy: string | null;
};
const format = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Kinshasa" });
const hour = new Intl.DateTimeFormat("fr-FR", { timeStyle: "short", timeZone: "Africa/Kinshasa" });

export default function ReviewActivityPage({ searchParams }: Props) {
  return <Suspense fallback={<PageSkeleton />}><Activity searchParams={searchParams} /></Suspense>;
}

function duration(seconds: number | null) {
  if (seconds === null) return "—";
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, "0")} s`;
}

function historyLink(period: ReviewPeriod, agentId?: string, activeOnly = false) {
  const query = new URLSearchParams({ period });
  if (agentId) query.set("agentId", agentId);
  if (activeOnly) query.set("activeOnly", "true");
  return `${path}?${query}#historique`;
}

async function Activity({ searchParams }: Pick<Props, "searchParams">) {
  const account = await readCurrentAccount();
  if (!account) redirect("/connexion");
  const monitor = can(account, "report.monitor");
  if (!monitor && !can(account, "report.review")) redirect("/signalements");

  const params = await searchParams;
  const period = typeof params.period === "string" && Object.hasOwn(REVIEW_PERIODS, params.period)
    ? params.period as ReviewPeriod : "TODAY";
  const agentId = monitor && typeof params.agentId === "string" && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(params.agentId)
    ? params.agentId.toLowerCase() : undefined;
  const activeOnly = params.activeOnly === "true";
  const page = pageIndex(params.page);
  const query = new URLSearchParams({ period, page: String(page), activeOnly: String(activeOnly) });
  if (agentId) query.set("agentId", agentId);
  const historyPath = monitor ? "/api/review-queue/history" : "/api/review-queue/me/history";
  const [rows, history] = await Promise.all([
    reviewActivity(monitor, period),
    readJson<ListPage<Treatment>>(`${historyPath}?${query}`).catch(() => null),
  ]);
  if (history && page > 0 && !history.items.length) redirect(historyLink(period, agentId, activeOnly));
  const selected = rows?.find(row => row.agentId === agentId);
  return (
    <Page className="min-w-0 gap-7 md:gap-8">
      <PageHeader title={monitor ? "Activité des agents" : "Mon activité"}
        back={{ href: "/signalements", label: "Signalements" }} actions={<RefreshButton />}
        description="Chaque validation ou rejet dans la file commune compte pour un traitement, y compris après un renvoi. Les dates suivent l’heure de Kinshasa.">
        <nav aria-label="Période des traitements" className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap">
          {Object.entries(REVIEW_PERIODS).map(([key, label]) => (
            <Button key={key} size="sm" variant={period === key ? "default" : "ghost"} nativeButton={false}
              render={<Link href={`${path}?period=${key}${agentId ? `&agentId=${agentId}` : ""}`} aria-current={period === key ? "page" : undefined} />}>
              {label}
            </Button>
          ))}
        </nav>
      </PageHeader>
      {rows ? <Summary rows={rows} monitor={monitor} period={period} /> : (
        <Alert variant="destructive"><AlertTitle>Indicateurs indisponibles. Actualisez la page.</AlertTitle></Alert>
      )}
      <div id="historique" className="min-w-0 scroll-mt-20">
        <PageSection title={activeOnly ? "Dossiers en cours" : "Historique des traitements"}
          description={agentId ? `Agent sélectionné · ${selected?.agent ?? history?.items[0]?.agent ?? "Aucune activité sur la période"}` : undefined}
          actions={<>
            {agentId && <Button size="sm" variant="outline" nativeButton={false}
              render={<Link href={historyLink(period, undefined, activeOnly)} />}>Tous les agents</Button>}
            <Button size="sm" variant="outline" nativeButton={false} render={<Link href={historyLink(period, agentId, !activeOnly)} />}>
              {activeOnly ? "Voir tout l’historique" : "En cours uniquement"}
            </Button>
          </>}>
          {!history ? <Alert variant="destructive"><AlertTitle>Historique indisponible. Actualisez la page.</AlertTitle></Alert>
            : history.total === 0 ? <LedgerEmpty>{activeOnly ? "Aucun dossier en cours." : "Aucun traitement sur cette période."}</LedgerEmpty>
            : <History history={history} monitor={monitor} />}
        </PageSection>
      </div>
    </Page>
  );
}

function Summary({ rows, monitor, period }: { rows: ReviewActivity[]; monitor: boolean; period: ReviewPeriod }) {
  const totals = reviewTotals(rows);
  const mine = !monitor ? rows[0] : undefined;
  return <>
    <div className="grid min-w-0 gap-3">
      <Figures>
        <Figure label="Dossiers traités" value={totals.treated.toLocaleString("fr-FR")} />
        <Figure label="Validés" value={totals.validated.toLocaleString("fr-FR")} />
        <Figure label="Rejetés" value={totals.rejected.toLocaleString("fr-FR")} />
        <Figure label="En cours" value={totals.active.toLocaleString("fr-FR")} />
      </Figures>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        {monitor && <p>{totals.agents ? `${totals.agents} agent${totals.agents > 1 ? "s" : ""} avec un dossier en cours` : "Aucun dossier en cours"}</p>}
        {mine && mine.averageSeconds !== null && <p>Temps moyen par dossier traité <strong className="ml-1 text-foreground">{duration(mine.averageSeconds)}</strong></p>}
        {mine && <OtherOutcomes row={mine} />}
        {monitor && totals.active > 0 && <Link href={historyLink(period, undefined, true)} className="font-medium text-primary hover:underline">
          Voir les dossiers en cours
        </Link>}
      </div>
    </div>
    {monitor && <PageSection title="Traitements par agent"
      description="Le dernier dossier en cours de chaque agent apparaît avec son heure de début. Sélectionnez un agent pour consulter son historique.">
      {rows.length ? <Table aria-label="Traitements par agent" className="tabular-nums max-xl:block">
        <TableHeader className="bg-accent max-xl:sr-only">
          <TableRow>
            <TableHead>Agent</TableHead>
            <TableHead>En cours</TableHead>
            {["Traités", "Validés", "Rejetés", "Temps moyen"].map(label =>
              <TableHead key={label} className="text-right">{label}</TableHead>)}
            <TableHead>Autres résultats</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="max-xl:block">
          {rows.map(row => <TableRow key={row.agentId} className="text-right max-xl:grid max-xl:grid-cols-4 max-xl:items-center max-xl:gap-3 max-xl:p-4 max-xl:text-left max-xl:[&>td]:border-0! max-xl:[&>td]:p-0!">
            <TableCell className="text-left whitespace-normal wrap-anywhere max-xl:col-span-2">
              <Link className="font-medium text-primary underline underline-offset-4" prefetch={false} href={historyLink(period, row.agentId)}>{row.agent}</Link>
            </TableCell>
            <TableCell className="text-left max-xl:col-span-2 max-xl:whitespace-normal">
              {row.latestActive ? (
                <div className="flex items-center gap-2 max-sm:flex-col max-sm:items-end max-sm:gap-1 max-sm:text-right">
                  <Link href={historyLink(period, row.agentId, true)} prefetch={false} aria-label={`Dossiers en cours de ${row.agent}`}>
                    <Badge variant="secondary">{row.active}<span className="xl:hidden">en cours</span></Badge>
                  </Link>
                  <div className="grid min-w-0">
                    <Link className="font-medium whitespace-normal text-primary hover:underline wrap-anywhere" href={`/signalements/${row.latestActive.reportId}`} prefetch={false}>
                      {row.latestActive.reference || "Ouvrir le dossier"}
                    </Link>
                    <time className="text-xs text-muted-foreground" dateTime={row.latestActive.startedAt} title={format.format(new Date(row.latestActive.startedAt))}>
                      Depuis {hour.format(new Date(row.latestActive.startedAt))}
                    </time>
                  </div>
                </div>
              ) : <><span className="block max-sm:text-right xl:hidden">Aucun dossier en cours</span><span className="max-xl:hidden">—</span></>}
            </TableCell>
            <TableCell className="font-semibold"><MobileLabel>Traités</MobileLabel>{(row.validated + row.rejected).toLocaleString("fr-FR")}</TableCell>
            <TableCell className="text-success"><MobileLabel>Validés</MobileLabel>{row.validated.toLocaleString("fr-FR")}</TableCell>
            <TableCell className="text-destructive"><MobileLabel>Rejetés</MobileLabel>{row.rejected.toLocaleString("fr-FR")}</TableCell>
            <TableCell className="whitespace-normal"><MobileLabel>Durée moy.</MobileLabel>{duration(row.averageSeconds)}</TableCell>
            <TableCell className="min-w-44 text-left text-xs whitespace-normal text-muted-foreground max-xl:col-span-full max-xl:empty:hidden xl:empty:after:content-['—']"><OtherOutcomes row={row} /></TableCell>
          </TableRow>)}
        </TableBody>
      </Table> : <LedgerEmpty>Aucun agent ni traitement sur cette période.</LedgerEmpty>}
    </PageSection>}
  </>;
}

function MobileLabel({ children }: { children: string }) {
  return <span className="block text-xs font-normal text-muted-foreground xl:hidden">{children}</span>;
}

function OtherOutcomes({ row }: { row: ReviewActivity }) {
  const items = [
    ["Libérés par l’agent", row.released], ["Expirés", row.expired],
    ["Libérés par l’admin", row.forced], ["Nouvelles analyses", row.analysis],
  ] as const;
  const summary = items.filter(([, count]) => count > 0).map(([label, count]) => `${label} (${count})`).join(" · ");
  return summary ? <span>{summary}</span> : null;
}

function History({ history, monitor }: { history: ListPage<Treatment>; monitor: boolean }) {
  return <>
    <Table aria-label="Historique des traitements" className="max-lg:block">
      <TableHeader className="bg-accent max-lg:sr-only">
        <TableRow>
          <TableHead>Dossier</TableHead>
          {monitor && <TableHead>Agent</TableHead>}
          <TableHead>Résultat</TableHead>
          <TableHead>Début</TableHead>
          <TableHead>Fin</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="max-lg:block">
        {history.items.map(item => <TableRow key={item.id} className="max-lg:grid max-lg:grid-cols-2 max-lg:gap-2 max-lg:p-4 max-lg:[&>td]:border-0! max-lg:[&>td]:p-0! max-lg:[&>td]:whitespace-normal max-lg:[&>td]:wrap-anywhere">
          <TableCell><Link className="font-medium text-primary underline underline-offset-4" prefetch={false} href={`/signalements/${item.reportId}`}>{item.reference || "Ouvrir le dossier"}</Link></TableCell>
          {monitor && <TableCell className="max-lg:col-span-2 max-lg:row-start-2">{item.agent}</TableCell>}
          <TableCell className="max-lg:col-start-2 max-lg:row-start-1 max-lg:text-right">
            {item.outcome === "active" ? <Badge variant="secondary">En cours</Badge>
              : item.outcome === "forced" && item.releasedBy ? `Libéré par ${item.releasedBy}` : results[item.outcome]}
          </TableCell>
          <TableCell className="max-lg:text-xs"><span className="block text-muted-foreground lg:hidden">Début</span>{format.format(new Date(item.startedAt))}</TableCell>
          <TableCell className="max-lg:text-right max-lg:text-xs"><span className="block text-muted-foreground lg:hidden">Fin</span>{item.endedAt ? format.format(new Date(item.endedAt)) : "—"}</TableCell>
        </TableRow>)}
      </TableBody>
    </Table>
    <TablePagination page={history.page} size={history.size} total={history.total} anchor="historique" label="Pagination des traitements" />
  </>;
}
