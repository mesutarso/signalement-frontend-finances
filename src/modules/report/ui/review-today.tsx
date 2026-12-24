import Link from "next/link";
import { Suspense } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";
import { Skeleton } from "@/components/ui/skeleton";
import { reviewTotals } from "@/modules/report/model/review-queue";
import { reviewActivity } from "@/modules/report/queries/review-queue";

export function ReviewToday({ monitor }: { monitor: boolean }) {
  return (
    <section className="@container min-w-0 rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 px-4 py-3 @3xl:px-6">
        <Link href="/signalements/activite" className="inline-flex items-center gap-3 text-primary hover:underline">
          <div>
            <h2 className="font-medium">{monitor ? "Activité des agents" : "Mon activité"}</h2>
            <p className="text-xs text-muted-foreground">Aujourd’hui · Kinshasa</p>
          </div>
          <HugeiconsIcon icon={ArrowRight02Icon} className="size-4" />
        </Link>
        <Suspense fallback={<Skeleton className="h-11 w-full @3xl:w-96" />}>
          <DailyFigures monitor={monitor} />
        </Suspense>
      </div>
    </section>
  );
}

async function DailyFigures({ monitor }: { monitor: boolean }) {
  const rows = await reviewActivity(monitor, "TODAY");
  if (!rows) return <p className="text-sm text-muted-foreground">Indicateurs indisponibles.</p>;
  const totals = reviewTotals(rows);
  const metrics = [
    ...(monitor ? [["Agents actifs", totals.agents]] as const : []),
    ["En cours", totals.active],
    ["Traités", totals.treated],
    ["Validés", totals.validated],
    ["Rejetés", totals.rejected],
  ] as const;
  return (
    <dl className="flex w-full flex-wrap justify-between gap-x-4 gap-y-3 text-sm @3xl:w-auto @3xl:gap-x-8">
      {metrics.map(([label, value]) => (
        <div key={label} className="grid gap-0.5">
          <dt className="whitespace-nowrap text-muted-foreground">{label}</dt>
          <dd className="text-xl leading-tight font-medium tabular-nums">{value.toLocaleString("fr-FR")}</dd>
        </div>
      ))}
    </dl>
  );
}
