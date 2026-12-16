"use client";

import { useState } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";
import type { Indicators } from "@/modules/report/model/indicators";
import { calendarLabel } from "@/modules/report/model/report";
import { francs } from "@/modules/report/model/reward";

const periods = [["week", "Semaine"], ["month", "Mois"]] as const;
const metrics = [
  ["received", "Signalements reçus"],
  ["treated", "Signalements traités"],
  ["findings", "Constats"],
  ["transmissions", "Dossiers transmis"],
  ["responses", "Réponses reçues"],
] as const;

export function Activity({ week, month }: Pick<Indicators, "week" | "month">) {
  const [period, setPeriod] = useState<"week" | "month">("week");
  const figures = period === "week" ? week : month;
  const largest = Math.max(1, ...metrics.map(([key]) => figures[key]));
  const { from, to } = figures;
  return (
    <section aria-labelledby="dashboard-activity" className="@container flex min-w-0 flex-col rounded-2xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5 @sm:px-6">
        <h2 id="dashboard-activity" className="text-xl font-medium">Activité</h2>
        <div role="group" aria-label="Période de l’activité" className="flex rounded-lg bg-muted p-1">
          {periods.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}
              className="min-h-7 rounded-md px-3 text-[13px] font-medium text-muted-foreground hover:text-primary aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm">
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-1 flex-col px-5 @sm:px-6" aria-live="polite" aria-atomic="true">
        {from && to && <p className="mt-1 text-[13px] text-muted-foreground">Du {calendarLabel(from)} au {calendarLabel(to)}</p>}
        <dl className="grid flex-1 content-evenly gap-y-3 py-5 text-sm">
          {metrics.map(([key, label]) => (
            <div key={key} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 @xs:grid-cols-[8rem_1fr]">
              <dt>{label}</dt>
              <dd className="contents @xs:flex @xs:items-center @xs:gap-2">
                <div aria-hidden="true" className="order-last col-span-2 h-2.5 flex-1 overflow-hidden rounded-sm bg-muted @xs:order-first">
                  <div className="h-full rounded-sm bg-sky transition-[width] duration-300" style={{ width: `${100 * figures[key] / largest}%` }} />
                </div>
                <span className="min-w-12 text-right text-base font-medium tabular-nums">{figures[key].toLocaleString("fr-FR")}</span>
              </dd>
            </div>
          ))}
        </dl>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t pt-4 text-sm">
          <span>Montant payé sur la période</span>
          <strong className="text-lg font-medium tabular-nums">{francs(figures.paidAmount)}</strong>
        </div>
      </div>
      <Link href={from && to ? `/indicateurs?from=${from}&to=${to}` : "/indicateurs"}
        className="flex min-h-12 items-center justify-between gap-2 rounded-b-2xl border-t px-5 text-sm font-medium text-primary hover:bg-accent @sm:px-6">
        Tous les indicateurs
        <HugeiconsIcon icon={ArrowRight02Icon} className="size-4" strokeWidth={2} />
      </Link>
    </section>
  );
}
