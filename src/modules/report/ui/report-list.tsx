import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StartReview } from "@/modules/report/ui/review-queue";
import { ReviewToday } from "@/modules/report/ui/review-today";
import { reviewSessions } from "@/modules/report/queries/review-queue";
import { Suspense } from "react";
import { Page, PageHeader } from "@/components/page";
import { workParams, type WorkFilters } from "@/modules/report/model/work-filters";
import { reportTitle, type ReportPage } from "@/modules/report/model/report";
import { QueueFilters } from "@/modules/report/ui/queue-filters";
import { ReportsTable, ReportsTableSkeleton } from "@/modules/report/ui/reports-table";
import { Alert, AlertTitle } from "@/components/ui/alert";

export function ReportList({
  page, filters, reviewer, monitor,
  result,
  validatedOnly = false,
}: {
  page: ReportPage | Promise<ReportPage>;
  filters: WorkFilters;
  reviewer: boolean;
  monitor: boolean;
  result: string;
  validatedOnly?: boolean;
}) {
  return (
    <Page className="gap-8 md:gap-8">
      <PageHeader title={validatedOnly ? "Dossiers" : "Signalements"}
        description={reviewer && filters.validation === "doubt" ? "File commune aux agents. Consulter un dossier le laisse disponible." : undefined}
        actions={reviewer || monitor ? <>
          {monitor && <Button variant="outline" nativeButton={false} render={<Link href="/signalements/activite" />}>Activité des agents</Button>}
          {reviewer && <StartReview />}
        </> : undefined} />
      {result === "validated" || result === "rejected" ? <Alert><AlertTitle>{result === "validated" ? "Signalement validé. Récompense attribuée." : "Signalement écarté."}</AlertTitle></Alert> : null}
      {result === "analyzing" ? <Alert><AlertTitle>Analyse de la pièce demandée.</AlertTitle></Alert> : null}
      {reviewer && !monitor && <ReviewToday monitor={false} />}
      <QueueFilters filters={filters} validatedOnly={validatedOnly} />
      <Suspense key={workParams(filters).toString()} fallback={<ReportsTableSkeleton validatedOnly={validatedOnly} />}>
        <ReportResults reviewer={reviewer} page={page} filters={filters} validatedOnly={validatedOnly} />
      </Suspense>
    </Page>
  );
}

async function ReportResults({ page, filters, validatedOnly, reviewer }: { reviewer: boolean; page: ReportPage | Promise<ReportPage>; filters: WorkFilters; validatedOnly: boolean }) {
  const { reports, page: pageIndex, size, total } = await page;
  const sessions = await reviewSessions(reviewer ? reports.filter(r => r.validationState === "doubt").map(r => r.id) : []);
  const list = encodeURIComponent(workParams({ ...filters, page: pageIndex ? String(pageIndex) : "" }).toString());
  const rows = reports.map(({ id, title, identifier, reportedAt, state, validationState, screeningReason, work, reporterName }) => ({
    id,
    title: reportTitle(title, identifier),
    href: `/signalements/${id}?list=${list}`,
    reportedAt,
    state,
    validationState,
    screeningReason,
    reviewer,
    session: sessions.get(id),
    work,
    reporterName: validatedOnly ? null : reporterName,
  }));
  return <ReportsTable rows={rows} pageIndex={pageIndex} pageSize={size} total={total} validatedOnly={validatedOnly} />;
}
