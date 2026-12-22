import { can } from "@/modules/access/model/account";
import { CaptureReportForm } from "@/modules/report/ui/campaign-reporting-forms";
import { ActionDialog } from "@/components/action-dialog";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { readJson } from "@/lib/api";
import { readCurrentAccount } from "@/modules/access/queries/read-current-account";
import { calendarLabel, findingLabel, reportedAtLabel } from "@/modules/report/model/report";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { FilterBar, FilterDateRange } from "@/components/filter-bar";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Figure, Figures as FigureGrid } from "@/components/figures";
import { Page, PageHeader, PageSection, PageSkeleton } from "@/components/page";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Figures, Indicators as IndicatorsData } from "@/modules/report/model/indicators";

const FINDINGS = ["fake-invoice", "missing-transmission", "understated", "non-normalized", "refusal", "unknown-seller", "nonconform", "vat-unregistered", "fake-normalization", "vat-without-normalization", "registered-non-normalized"];

export default function IndicatorsPage({ searchParams }: PageProps<"/indicateurs">) {
  return <Suspense fallback={<PageSkeleton />}><Indicators searchParams={searchParams} /></Suspense>;
}

function amount(value: number): string {
  return value.toLocaleString("fr-FR");
}

function periodLabel(figures: Figures): string {
  if (!figures.from || !figures.to) {
    return "Ensemble";
  }
  return `Du ${calendarLabel(figures.from)} au ${calendarLabel(figures.to)}`;
}

type Archive = { id: string; kind: string; from: string; to: string; figures: Figures; generatedAt: string };

const weekLabel = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const archiveDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Kinshasa" });

function ArchiveRow({ report }: { report: Archive }) {
  const f = report.figures;
  const monthly = report.kind === "monthly";
  const from = new Date(report.from);
  const label = monthly ? monthLabel.format(from) : weekLabel.formatRange(from, new Date(report.to));
  const details = [
    ["Dossiers transmis", f.transmissions], ["Réponses", f.responses], ["Récompenses", f.rewards],
    ["Paiements", f.payments], ["Tirages", f.draws], ["Alertes", f.alerts],
  ] as const;
  return (
    <details className="group">
      <summary className="grid cursor-pointer list-none grid-cols-[repeat(6,minmax(0,1fr))_1rem] items-center gap-x-1 gap-y-2 md:gap-x-3 px-3 py-3 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:grid-cols-[minmax(13rem,2fr)_repeat(3,1fr)_1.4fr_auto] [&::-webkit-details-marker]:hidden">
        <span className="col-span-3 grid min-w-0 md:col-auto">
          <span className="text-xs text-muted-foreground">{monthly ? "Note mensuelle" : "Semaine"}</span>
          <span className="font-medium first-letter:uppercase">{label}</span>
        </span>
        {([["Reçus", f.received], ["Traités", f.treated], ["Constats", f.findings]] as const).map(([title, value]) => (
          <span key={title} className="col-span-2 row-start-2 text-left tabular-nums md:col-auto md:row-auto md:text-right">
            <span className="block text-xs text-muted-foreground md:sr-only">{title}</span>{amount(value)}
          </span>
        ))}
        <span className="col-span-3 col-start-4 row-start-1 text-right font-medium tabular-nums md:col-auto md:row-auto">
          <span className="sr-only">Montant payé </span>{amount(f.paidAmount)} FC
        </span>
        <svg aria-hidden="true" className="col-start-7 row-start-1 size-4 text-muted-foreground group-open:rotate-180 md:col-auto md:row-auto" viewBox="0 0 16 16" fill="none">
          <path d="m3 6 5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="grid gap-3 bg-muted/50 px-3 py-4">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {details.map(([title, value]) => (
            <div key={title}>
              <dt className="text-xs text-muted-foreground">{title}</dt>
              <dd className="font-medium tabular-nums">{amount(value)}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">Archivé le <time dateTime={report.generatedAt}>{archiveDate.format(new Date(report.generatedAt))}</time> · Kinshasa</p>
      </div>
    </details>
  );
}

async function Archives() {
  const reports = await readJson<Archive[]>("/api/campaign-reports").catch(() => null);
  if (!reports) return <p className="text-sm text-destructive">Archives indisponibles.</p>;
  if (!reports.length) return <p className="text-sm text-muted-foreground">Aucun rapport archivé.</p>;
  return (
    <div className="grid min-w-0 gap-2">
      <div className="divide-y overflow-hidden rounded-xl border bg-card">
        <div aria-hidden="true" className="hidden grid-cols-[minmax(13rem,2fr)_repeat(3,1fr)_1.4fr_auto] gap-x-3 bg-muted/50 px-3 py-2 text-right text-xs font-medium text-muted-foreground md:grid">
          <span className="text-left">Période</span><span>Reçus</span><span>Traités</span><span>Constats</span><span>Montant payé</span><span className="w-4" />
        </div>
        {reports.slice(0, 3).map(report => <ArchiveRow key={report.id} report={report} />)}
        {reports.length > 3 && (
          <details className="group/older divide-y">
            <summary className="cursor-pointer px-3 py-3 text-sm font-medium text-primary hover:bg-accent">
              <span className="group-open/older:hidden">Voir les archives précédentes ({reports.length - 3})</span>
              <span className="hidden group-open/older:inline">Masquer les archives précédentes</span>
            </summary>
            {reports.slice(3).map(report => <ArchiveRow key={report.id} report={report} />)}
          </details>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Les dossiers traités peuvent avoir été reçus avant la période.</p>
    </div>
  );
}

async function Indicators({ searchParams }: Pick<PageProps<"/indicateurs">, "searchParams">) {
  const account = await readCurrentAccount();
  if (!account) {
    redirect("/connexion");
  }
  if (!can(account, "indicator.read")) {
    redirect("/signalements");
  }
  const params = await searchParams;
  const from = String(params.from ?? "");
  const to = String(params.to ?? "");
  const finding = FINDINGS.includes(String(params.finding ?? "")) ? String(params.finding) : "";
  const query = new URLSearchParams();
  if (/^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    query.set("from", from);
    query.set("to", to);
  }
  if (finding) {
    query.set("finding", finding);
  }
  const showBudget = can(account, "setting.read");
  const [indicators, budget] = await Promise.all([
    readJson<IndicatorsData>(`/api/indicators?${query}`).catch(() => null),
    showBudget ? readJson<{ amount: number | null; approvedAmount: number; paidAmount: number }>("/api/campaign-budget").catch(() => null) : null,
  ]);
  const rows: [string, (figures: Figures) => string][] = [
    ["Signalements reçus", (figures) => amount(figures.received)],
    ["Signalements traités", (figures) => amount(figures.treated)],
    ["Constats", (figures) => amount(figures.findings)],
    ["Dossiers transmis", (figures) => amount(figures.transmissions)],
    ["Réponses des services", (figures) => amount(figures.responses)],
    ["Récompenses", (figures) => amount(figures.rewards)],
    ["Paiements", (figures) => amount(figures.payments)],
    ["Montant payé", (figures) => `${amount(figures.paidAmount)} FC`],
    ["Tirages", (figures) => amount(figures.draws)],
    ["Alertes", (figures) => amount(figures.alerts)],
  ];
  const columns = indicators ? [
    { title: "Période choisie", figures: indicators.figures },
    { title: "Semaine", figures: indicators.week },
    { title: "Mois", figures: indicators.month },
  ] : [];
  return (
    <Page className="max-w-6xl">
      <PageHeader
        title="Indicateurs"
        actions={can(account, "reporting.write") ? <ActionDialog label="Archiver un rapport" title="Rapport de la dernière période close"><CaptureReportForm /></ActionDialog> : undefined}
      />
      {showBudget && (
        <PageSection title="Budget prévisionnel des récompenses">
          {budget ? (
            <FigureGrid columns={3}>
              <Figure compact label="Budget" value={budget.amount === null ? "Non renseigné" : amount(budget.amount) + " FC"} />
              <Figure compact label="Récompenses approuvées" value={amount(budget.approvedAmount) + " FC"} />
              <Figure compact label="Montant payé" value={amount(budget.paidAmount) + " FC"}
                note={budget.amount ? (100 * budget.paidAmount / budget.amount).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " % du budget" : undefined} />
            </FigureGrid>
          ) : <p className="text-sm text-destructive">Budget indisponible.</p>}
        </PageSection>
      )}
      <FilterBar
        key={JSON.stringify([finding, from, to])}
        action="/indicateurs"
        label="Filtres des indicateurs"
        clearHref={finding || from || to ? "/indicateurs" : undefined}
        secondary={
          <Field className="min-w-0">
            <FieldLabel htmlFor="filter-finding">Constat</FieldLabel>
            <NativeSelect id="filter-finding" name="finding" defaultValue={finding} className="w-full">
              <NativeSelectOption value="">Tous les constats</NativeSelectOption>
              {FINDINGS.map((item) => <NativeSelectOption key={item} value={item}>{findingLabel(item)}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
        }
      >
        <FilterDateRange from={{ name: "from", value: from }} to={{ name: "to", value: to }} />
      </FilterBar>
      {!indicators ? <Alert variant="destructive"><AlertTitle>Les indicateurs sont indisponibles. Actualisez la page.</AlertTitle></Alert> : (
        <>
          <div className="grid gap-3">
            <FigureGrid>
              <Figure label="Reçus" value={amount(indicators.figures.received)} />
              <Figure label="Traités" value={amount(indicators.figures.treated)} />
              <Figure label="Constats" value={amount(indicators.figures.findings)} />
              <Figure label="Payé (FC)" value={amount(indicators.figures.paidAmount)} />
            </FigureGrid>
            <p className="text-[13px] leading-5 text-muted-foreground">{periodLabel(indicators.figures)}. Lecture du {reportedAtLabel(indicators.asOf)}.{indicators.finding ? ` Constats filtrés : ${findingLabel(indicators.finding)}.` : ""}</p>
          </div>
          <PageSection title="Comparaison des périodes">
            <Table aria-label="Indicateurs par période">
              <TableHeader>
                <TableRow>
                  <TableHead>Indicateur</TableHead>
                  {columns.map((column) => (
                    <TableHead key={column.title} className="text-right whitespace-normal">
                      <span className="block text-foreground">{column.title}</span>
                      <span className="block text-xs font-normal text-muted-foreground">{shortPeriod(column.figures)}</span>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(([label, read]) => (
                  <TableRow key={label}>
                    <TableCell>{label}</TableCell>
                    {columns.map((column) => <TableCell key={column.title} className="text-right font-medium tabular-nums">{read(column.figures)}</TableCell>)}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </PageSection>

        </>
      )}
      <PageSection title="Rapports archivés">
        <Suspense fallback={<p className="text-sm text-muted-foreground">Chargement des archives…</p>}><Archives /></Suspense>
      </PageSection>
    </Page>
  );
}

function shortPeriod(figures: Figures): string {
  return figures.from && figures.to ? `${calendarLabel(figures.from)} – ${calendarLabel(figures.to)}` : "Ensemble";
}
