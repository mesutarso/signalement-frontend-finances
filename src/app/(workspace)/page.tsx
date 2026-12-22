import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight01Icon, ArrowRight02Icon, ArrowUpRight01Icon, FolderCheckIcon, InboxIcon,
  SearchList01Icon, UserMinus01Icon, UserSettings01Icon,
} from "@hugeicons/core-free-icons";
import { cn } from "cn";
import { PageSkeleton } from "@/components/page";
import { RefreshButton } from "@/components/refresh-button";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { readJson } from "@/lib/api";
import { can, type AccountRole } from "@/modules/access/model/account";
import { Skeleton } from "@/components/ui/skeleton";
import { readCurrentAccount } from "@/modules/access/queries/read-current-account";
import { readAvailability } from "@/modules/availability/queries/read-availability";
import type { DashboardActivity } from "@/modules/report/model/indicators";
import type { PaymentItem } from "@/modules/report/model/payment";
import { reportedAtParts, reportTitle, type ReportSummary } from "@/modules/report/model/report";
import { Activity } from "@/modules/report/ui/dashboard/activity";
import { PaymentSummary, RecentStatements } from "@/modules/report/ui/dashboard/payments";
import type { PaymentOverview } from "@/modules/report/ui/payment-overview";
import { ValidationTag } from "@/modules/report/ui/report-marks";

type RecentReport = Pick<ReportSummary, "id" | "identifier" | "reportedAt" | "title" | "state" | "validationState"> & {
  sellerName: string | null;
};
type Summary = { total: number; doubt: number; validated: number; rejected: number; reports: RecentReport[] };
type SummaryRequest = Promise<Summary | null>;

export default function DashboardPage() {
  return <Suspense fallback={<PageSkeleton />}><Dashboard /></Suspense>;
}

function count(value?: number) {
  return value?.toLocaleString("fr-FR") ?? "—";
}

async function Dashboard() {
  const account = await readCurrentAccount();
  if (!account) redirect("/connexion");
  if (account.role === "AGENT") redirect("/signalements");

  const reports = can(account, "report.read");
  if (!reports && can(account, "letter.read")) redirect("/courriers");
  const admin = account.role === "ADMINISTRATOR";
  const indicators = reports && can(account, "indicator.read");
  const payments = can(account, "payment.read");
  const rewards = can(account, "reward.read") || can(account, "payment.execute");
  const summary = reports ? readJson<Summary>("/api/reports/dashboard").catch(() => null) : null;
  const date = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "full", timeStyle: "short", timeZone: "Africa/Kinshasa",
  }).format(new Date());
  return (
    <div data-dashboard className="@container grid min-w-0 gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-3xl leading-tight font-medium tracking-tight @xl:text-4xl">Tableau de bord</h1>
          <p className="text-sm text-muted-foreground first-letter:uppercase">{date} · Kinshasa</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Suspense fallback={<Skeleton className="h-4 w-32" />}><Availability /></Suspense>
          <RefreshButton />
        </div>
      </header>

      {summary && (
        <Suspense fallback={<Skeleton className="h-44 rounded-2xl @2xl:h-24" />}>
          <ReportMetrics summary={summary} />
        </Suspense>
      )}
      {(payments || indicators) && (
        <div className={cn("grid min-w-0 gap-5", payments && (indicators || !reports) && "@min-[49rem]:grid-cols-[1.1fr_1fr]")}>
          {payments && <Suspense fallback={<PanelSkeleton />}><Payments rewards={rewards} /></Suspense>}
          {indicators && <Suspense fallback={<PanelSkeleton />}><ActivityPanel /></Suspense>}
          {payments && !reports && <Suspense fallback={<PanelSkeleton />}><Statements role={account.role} /></Suspense>}
        </div>
      )}
      {summary && (
        <Suspense fallback={<PanelSkeleton />}>
          <RecentReports summary={summary} monitor={can(account, "report.monitor")} />
        </Suspense>
      )}
      {admin && <Suspense fallback={<Skeleton className="h-5 w-44" />}><AccountCount /></Suspense>}
    </div>
  );
}

function PanelSkeleton() {
  return <Skeleton className="h-80 rounded-2xl" />;
}

async function Availability() {
  const availability = await readAvailability();
  return (
    <span title={availability.message} className={cn("inline-flex items-center gap-2 text-[13px]", availability.available ? "text-success" : "text-destructive")}>
      <span className="size-2 rounded-full bg-current" />
      {availability.available ? "Service disponible" : "Service indisponible"}
    </span>
  );
}

async function Payments({ rewards }: { rewards: boolean }) {
  const overview = await readJson<PaymentOverview>("/api/payment-transfers/overview").catch(() => null);
  return <PaymentSummary overview={overview} rewards={rewards} />;
}

async function Statements({ role }: { role: AccountRole }) {
  const statements = await readJson<{ items: PaymentItem[] }>("/api/payment-statements?page=0").catch(() => null);
  return <RecentStatements role={role} items={statements?.items} />;
}

async function ActivityPanel() {
  const activity = await readJson<DashboardActivity>("/api/indicators/activity").catch(() => null);
  return activity ? <Activity {...activity} /> : (
    <p className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground">Indicateurs indisponibles.</p>
  );
}

async function AccountCount() {
  const total = await readJson<number>("/api/accounts/count").catch(() => undefined);
  return (
    <Link href="/comptes" className="inline-flex w-fit items-center gap-2 text-sm font-medium text-primary hover:underline">
      <HugeiconsIcon icon={UserSettings01Icon} className="size-4" />
      Comptes utilisateurs ({count(total)})
      <HugeiconsIcon icon={ArrowRight02Icon} className="size-4" />
    </Link>
  );
}

async function ReportMetrics({ summary }: { summary: SummaryRequest }) {
  const data = await summary;
  if (!data) return <Alert variant="destructive"><AlertTitle>Signalements indisponibles. Actualisez la page.</AlertTitle></Alert>;
  const metrics = [
    { label: "Signalements", total: data.total, href: "/signalements", icon: InboxIcon, color: "bg-accent text-primary" },
    { label: "À vérifier", total: data.doubt, href: "/signalements?validation=doubt", icon: SearchList01Icon, color: "bg-warning-soft text-warning" },
    { label: "Dossiers validés", total: data.validated, href: "/dossiers-valides", icon: FolderCheckIcon, color: "bg-success-soft text-success" },
    { label: "Rejetés", total: data.rejected, href: "/signalements?validation=rejected", icon: UserMinus01Icon, color: "bg-muted text-muted-foreground" },
  ];
  return (
    <nav aria-label="Suivi des signalements" className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border shadow-xs @2xl:grid-cols-4">
      {metrics.map(({ label, total, href, icon, color }) => (
        <Link key={href} href={href} className="group relative flex items-center gap-2 bg-card px-3 py-4 transition-colors hover:bg-accent focus-visible:-outline-offset-2 @3xl:gap-3 @3xl:px-4 @4xl:px-6 @4xl:py-5">
          <span className={cn("hidden size-8 shrink-0 place-items-center rounded-xl @min-[22rem]:grid @3xl:size-9 @4xl:size-11", color)}>
            <HugeiconsIcon icon={icon} className="size-5 @4xl:size-6" strokeWidth={1.7} />
          </span>
          <span className="grid gap-1">
            <span className="text-sm text-muted-foreground group-hover:text-primary">{label}</span>
            <strong className="text-2xl leading-none font-medium tracking-tight tabular-nums @2xl:text-3xl">{count(total)}</strong>
          </span>
          <HugeiconsIcon icon={ArrowUpRight01Icon} className="absolute top-3 right-3 hidden size-4 @4xl:block text-primary opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
        </Link>
      ))}
    </nav>
  );
}

async function RecentReports({ summary, monitor }: { summary: SummaryRequest; monitor: boolean }) {
  const items = (await summary)?.reports;
  if (!items) return null;
  return (
    <section aria-labelledby="dashboard-recent" className="min-w-0 rounded-2xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 @xl:px-6">
        <h2 id="dashboard-recent" className="text-xl font-medium">Derniers signalements</h2>
        <div className="flex items-center gap-5 text-sm font-medium text-primary">
          {monitor && <Link href="/signalements/activite" className="hover:underline">Activité des agents</Link>}
          <Link href="/signalements" className="inline-flex items-center gap-1.5 hover:underline">Voir tout <HugeiconsIcon icon={ArrowRight02Icon} className="size-4" /></Link>
        </div>
      </div>
      {items.length ? (
        <ul className="divide-y border-t">
          {items.map(report => {
            const { date, time } = reportedAtParts(report.reportedAt);
            const title = report.sellerName || reportTitle(report.title, report.identifier);
            return (
              <li key={report.id}>
                <Link href={`/signalements/${report.id}`} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 px-5 py-3 text-sm hover:bg-muted focus-visible:-outline-offset-2 @xl:grid-cols-[minmax(0,1fr)_7rem_12rem_auto] @xl:px-6">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{title}</span>
                    <span className="text-xs text-muted-foreground @xl:hidden">{date} · {time}</span>
                  </span>
                  <ValidationTag state={report.validationState} assignmentState={report.state} />
                  <time dateTime={report.reportedAt} className="hidden text-right text-[13px] text-muted-foreground tabular-nums @xl:block">{date} · {time}</time>
                  <HugeiconsIcon icon={ArrowRight01Icon} className="size-4 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <p className="border-t p-5 text-sm text-muted-foreground">Aucun signalement enregistré.</p>}
    </section>
  );
}
