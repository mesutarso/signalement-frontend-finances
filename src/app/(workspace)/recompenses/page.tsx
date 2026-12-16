import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { FilterBar } from "@/components/filter-bar";
import { LedgerEmpty } from "@/components/ledger";
import { Page, PageHeader, PageSkeleton } from "@/components/page";
import { TablePagination } from "@/components/table-pagination";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { readJson } from "@/lib/api";
import { can } from "@/modules/access/model/account";
import { readCurrentAccount } from "@/modules/access/queries/read-current-account";
import { pageIndex, type ListPage } from "@/modules/report/model/administration";
import { validationLabel } from "@/modules/report/model/assessment";
import { calendarLabel, formatDeclarantName } from "@/modules/report/model/report";
import { francs, type DeclarantReward, type RewardReport } from "@/modules/report/model/reward";
import type { TransferEnvironment } from "@/modules/report/model/transfer";
import { PendingRewardsRefresh, RewardsTable } from "@/modules/report/ui/rewards-table";

type RewardPage = ListPage<DeclarantReward> & { environment: TransferEnvironment; paymentConfigured: boolean };

export default function RewardsPage({ searchParams }: PageProps<"/recompenses">) {
  return <Suspense fallback={<PageSkeleton />}><Rewards searchParams={searchParams} /></Suspense>;
}

async function Rewards({ searchParams }: Pick<PageProps<"/recompenses">, "searchParams">) {
  const account = await readCurrentAccount();
  if (!account) redirect("/connexion");
  const canPay = can(account, "payment.execute");
  if (!can(account, "reward.read") && !canPay) redirect("/");
  const params = await searchParams;
  const page = pageIndex(params.page);
  const sort = params.sort === "amount-desc" || params.sort === "amount-asc" ? params.sort : "recent";
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const search = query ? `&q=${encodeURIComponent(query)}` : "";
  const searchLabel = canPay || can(account, "report.identity") ? "Nom ou numéro de téléphone" : "Numéro de téléphone";
  const id = typeof params.examiner === "string" && /^[a-f0-9-]{36}$/i.test(params.examiner) ? params.examiner : null;
  const [rewards, reports] = await Promise.all([
    readJson<RewardPage>(`/api/rewards/declarants?page=${page}&sort=${sort}${search}`).catch(() => null),
    id ? readJson<ListPage<RewardReport>>(`/api/rewards/declarants/${id}/reports?page=${pageIndex(params.signalements)}`).catch(() => null) : null,
  ]);

  const context = `/recompenses?sort=${sort}&page=${rewards?.page ?? page}${search}`;
  if (id) {
    const group = rewards?.items.find(item => item.reportId === id);
    return <Page className="max-w-6xl">
      <PageHeader title={formatDeclarantName(group?.name ?? null) ?? group?.phone ?? "Signalements du déclarant"}
        back={{ href: context, label: "Récompenses" }}
        description={group ? `${group.validated} facture${group.validated > 1 ? "s validées" : " validée"} · ${francs(group.amount)} à payer` : undefined}
        actions={can(account, "declarant.read") && <Button variant="outline" nativeButton={false}
          render={<Link href={`/declarants?signalement=${id}`} />}>Situation du déclarant</Button>} />
      {reports ? <ReportList reports={reports} canOpen={can(account, "report.read")} /> :
        <Alert variant="destructive"><AlertTitle>Les signalements sont indisponibles. Actualisez la liste des récompenses.</AlertTitle></Alert>}
    </Page>;
  }

  return (
    <Page className="max-w-7xl">
      <PageHeader title="Récompenses"
        description="Seules les factures validées non payées figurent dans cette liste."
        actions={<>
          {canPay && rewards?.environment === "sandbox" && <Badge variant="warning">Mode test Araka</Badge>}
          {can(account, "payment.read") && <Button variant="outline" nativeButton={false} render={<Link href="/paiements/journal" />}>Journal des transactions</Button>}
          {can(account, "payment.read") && <Button variant="outline" nativeButton={false} render={<Link href="/etats" />}>États de paiement</Button>}
        </>} />
      <div className="max-w-2xl">
        <FilterBar key={query} action="/recompenses" label="Rechercher un déclarant" submitLabel="Rechercher"
          clearHref={query ? `/recompenses?sort=${sort}` : undefined}>
          <input type="hidden" name="sort" value={sort} />
          <Input type="search" name="q" aria-label={searchLabel} placeholder={searchLabel}
            defaultValue={query} maxLength={120} autoComplete="off" />
        </FilterBar>
      </div>
      {!rewards ? <Alert variant="destructive"><AlertTitle>Les récompenses sont indisponibles. Actualisez la page.</AlertTitle></Alert> : (
        <div className="grid min-w-0 gap-4">
          {canPay && !rewards.paymentConfigured && <Alert variant="destructive"><AlertTitle>Le service de versement Araka est indisponible.</AlertTitle></Alert>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-medium">{rewards.total.toLocaleString("fr-FR")} déclarant{rewards.total !== 1 ? "s" : ""}</h2>
            <nav aria-label="Tri des récompenses" className="flex flex-wrap gap-2">
              {([["recent", "À payer en premier"], ["amount-desc", "Montant décroissant"], ["amount-asc", "Montant croissant"]] as const)
                .map(([value, label]) => (
                  <Button key={value} size="sm" variant={sort === value ? "default" : "outline"} nativeButton={false}
                    render={<Link href={value === "recent" && !query ? "/recompenses" : `/recompenses?sort=${value}${search}`}
                      aria-current={sort === value ? "page" : undefined} />}>{label}</Button>
                ))}
            </nav>
          </div>
          <RewardsTable key={`${account.id}:${rewards.environment}`} groups={rewards.items} environment={rewards.environment}
            configured={rewards.paymentConfigured} canPay={canPay} canReturn={canPay || can(account, "reward.approve")}
            context={context} />
          {!rewards.items.length && <LedgerEmpty>{query
            ? "Aucun déclarant avec des factures validées non payées ne correspond à cette recherche."
            : "Aucune facture validée en attente de paiement."}</LedgerEmpty>}
          <TablePagination page={rewards.page} size={rewards.size} total={rewards.total} label="Pagination des déclarants" />
        </div>
      )}
    </Page>
  );
}

const paymentLabels: Record<string, string> = {
  duplicate: "Doublon à vérifier", pending: "En cours", reserved: "Dans un état de paiement", returned: "Renvoyée", due: "À payer", tested: "Test réussi",
};

function ReportList({ reports, canOpen }: { reports: ListPage<RewardReport>; canOpen: boolean }) {
  return <div className="grid min-w-0 gap-4">
    <PendingRewardsRefresh active={reports.items.some(report => report.state === "pending")} />
    <h2 className="text-lg font-medium">Signalements hors factures payées ({reports.total})</h2>
    <Table aria-label="Signalements du déclarant">
      <TableHeader><TableRow>
        <TableHead>Signalement</TableHead><TableHead>Date</TableHead><TableHead>Validation</TableHead>
        <TableHead className="text-right">Récompense</TableHead><TableHead>Versement</TableHead>
      </TableRow></TableHeader>
      <TableBody>{reports.items.map(report => (
        <TableRow key={report.id}>
          <TableCell>{canOpen ? <Link className="ref text-primary hover:underline" href={`/signalements/${report.id}`}>{report.reference}</Link> : report.reference}</TableCell>
          <TableCell>{calendarLabel(report.date)}</TableCell>
          <TableCell>
            <Badge variant={report.outcome === "validated" ? "success" : "outline"}>{validationLabel(report.outcome)}</Badge>
            {report.reason && <p className="mt-1 max-w-sm text-xs whitespace-normal text-muted-foreground wrap-anywhere">{report.reason}</p>}
          </TableCell>
          <TableCell className="text-right tabular-nums">{report.amount === null ? "—" : francs(report.amount)}</TableCell>
          <TableCell>{report.state ? paymentLabels[report.state] : "—"}</TableCell>
        </TableRow>
      ))}</TableBody>
    </Table>
    <TablePagination page={reports.page} size={reports.size} total={reports.total} label="Pagination des signalements" pageParam="signalements" />
  </div>;
}
