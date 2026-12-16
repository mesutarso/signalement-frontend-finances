import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LedgerEmpty } from "@/components/ledger";
import { Page, PageHeader, PageSkeleton } from "@/components/page";
import { RefreshButton } from "@/components/refresh-button";
import { TablePagination } from "@/components/table-pagination";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { readJson } from "@/lib/api";
import { can } from "@/modules/access/model/account";
import { readCurrentAccount } from "@/modules/access/queries/read-current-account";
import { pageIndex, type ListPage } from "@/modules/report/model/administration";
import { formatDeclarantName } from "@/modules/report/model/report";
import { ReportDetails } from "@/modules/report/ui/report-details";
import { reviewSessions } from "@/modules/report/queries/review-queue";
import { ReviewRow, StartReview } from "@/modules/report/ui/review-queue";
import { ReportSheet } from "@/modules/report/ui/report-sheet";

type ReturnedInvoice = {
  reportId: string;
  reference: string;
  documentNumber: string | null;
  sellerName: string | null;
  declarant: string | null;
  reason: string;
  returnedAt: string;
  returnedBy: string | null;
};

const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Kinshasa" });
const path = "/paiements/renvois";

export default function ReturnsPage({ searchParams }: PageProps<"/paiements/renvois">) {
  return <Suspense fallback={<PageSkeleton />}><Returns searchParams={searchParams} /></Suspense>;
}

async function Returns({ searchParams }: Pick<PageProps<"/paiements/renvois">, "searchParams">) {
  const account = await readCurrentAccount();
  if (!account) redirect("/connexion");
  if (!can(account, "report.read") || !can(account, "report.review")) redirect("/");
  const params = await searchParams;
  const page = pageIndex(params.page);
  const list = await readJson<ListPage<ReturnedInvoice>>(`/api/reports/payment-returns?page=${page}`).catch(() => null);
  const result = params.result === "validate" || params.result === "reject" ? params.result : null;
  if (list && page > 0 && list.items.length === 0) {
    const last = Math.max(0, Math.ceil(list.total / list.size) - 1);
    redirect(`${path}?page=${last}${result ? `&result=${result}` : ""}`);
  }
  const context = `${path}?page=${page}`;
  const sessions = await reviewSessions(list?.items.map(item => item.reportId) ?? []);
  const selected = list?.items.find(item => item.reportId === params.dossier);
  return (
    <Page className="max-w-7xl gap-6 md:gap-8">
      <PageHeader title="Factures renvoyées" actions={<><RefreshButton />{list && list.total > 0 && <StartReview returned />}</>}
        description="Examinez le motif du renvoi et la facture. Une facture revalidée revient dans les récompenses à payer." />
      {!list ? (
        <Alert variant="destructive"><AlertTitle>Les renvois sont indisponibles. Actualisez la page.</AlertTitle></Alert>
      ) : <>
        {result && <Alert role="status" className="bg-success-soft text-success">
          <AlertTitle>{result === "validate" ? "Facture revalidée et remise dans Récompenses." : "Facture rejetée. Elle reste exclue du paiement."}</AlertTitle>
        </Alert>}
        {params.dossier && !selected && <Alert role="status"><AlertTitle>Cette facture ne figure plus sur cette page. La liste a été actualisée.</AlertTitle></Alert>}
        {list.total === 0 ? <LedgerEmpty>Aucune facture renvoyée en attente de vérification.</LedgerEmpty> : (
          <div className="grid min-w-0 gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-medium">{list.total.toLocaleString("fr-FR")} facture{list.total > 1 && "s"} à réexaminer</h2>
              <span className="text-sm text-muted-foreground">Renvois les plus anciens en premier</span>
            </div>
            <Table aria-label="Factures renvoyées" className="max-md:block md:table-fixed">
              <TableHeader className="bg-accent max-md:sr-only">
                <TableRow>
                  <TableHead className="w-[29%]">Facture et signalement</TableHead>
                  <TableHead>Motif du renvoi</TableHead>
                  <TableHead className="w-40">Date et auteur</TableHead>
                  <TableHead className="w-52 text-right">Traitement</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="max-md:block">
                {list.items.map(item => (
                  <TableRow key={item.reportId} className="max-md:grid max-md:grid-cols-[1fr_auto] max-md:gap-3 max-md:p-4 max-md:[&>td]:border-0! max-md:[&>td]:p-0">
                    <TableCell className="whitespace-normal wrap-anywhere max-md:col-span-2">
                      <p className="font-semibold">{item.documentNumber || item.reference}</p>
                      {item.sellerName && <p>{item.sellerName}</p>}
                      <p className="text-xs text-muted-foreground">{[item.documentNumber && item.reference, formatDeclarantName(item.declarant)].filter(Boolean).join(" · ")}</p>
                    </TableCell>
                    <TableCell className="whitespace-normal max-md:col-span-2">
                      <div className="border-l-2 border-warning/45 pl-3 leading-5 wrap-anywhere">
                        <span className="block text-xs font-medium text-warning md:hidden">Motif du renvoi</span>
                        {item.reason}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <time className="tabular-nums" dateTime={item.returnedAt}>{date.format(new Date(item.returnedAt))}</time>
                      <p className="text-xs wrap-anywhere text-muted-foreground">{item.returnedBy ?? "Compte indisponible"}</p>
                    </TableCell>
                    <TableCell className="text-right max-md:self-center max-sm:col-span-2">
                      <ReviewRow id={item.reportId} returned href={`${context}&dossier=${item.reportId}`} session={sessions.get(item.reportId)} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <TablePagination page={list.page} size={list.size} total={list.total} label="Pagination des factures renvoyées" />
          </div>
        )}
        {selected && <ReportSheet key={selected.reportId} closeHref={context} openerId={`review-${selected.reportId}`} title="Réexaminer la facture">
          <div className="mb-5 rounded-md bg-warning-soft p-4 text-sm text-warning">
            <p className="font-semibold">Motif du renvoi</p>
            <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{selected.reason}</p>
          </div>
          <Suspense fallback={<PageSkeleton />}>
            <ReportDetails account={account} id={selected.reportId} search={params} inPanel returnPage={page} />
          </Suspense>
        </ReportSheet>}
      </>}
    </Page>
  );
}
