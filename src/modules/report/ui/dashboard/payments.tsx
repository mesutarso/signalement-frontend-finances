import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon, ArrowRight02Icon, ArrowUpRight01Icon, Wallet01Icon } from "@hugeicons/core-free-icons";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { type AccountRole } from "@/modules/access/model/account";
import { paymentStatusLabel, paymentStatusVariant, type PaymentItem } from "@/modules/report/model/payment";
import { francs } from "@/modules/report/model/reward";
import { PAYMENT_OVERVIEW_PATH, paymentOverviewLabels, type PaymentOverview } from "@/modules/report/ui/payment-overview";

type Totals = PaymentOverview["totals"];

function PaidShare({ paid, outstanding }: Totals) {
  const total = paid + outstanding;
  if (!total) return null;
  const percent = 100 * paid / total;
  const display = percent > 0 && percent < 1 ? "< 1" : percent > 99 && percent < 100 ? "> 99" : Math.round(percent);
  return (
    <div className="relative grid size-[5.25rem] shrink-0 place-content-center text-center">
      <svg className="absolute inset-0 size-full -rotate-90" viewBox="0 0 90 90" fill="none" strokeWidth="7" aria-hidden="true">
        <circle cx="45" cy="45" r="40" stroke="currentColor" opacity="0.2" />
        <circle cx="45" cy="45" r="40" stroke="#64e2c5" pathLength="100" strokeDasharray={`${percent} 100`} />
      </svg>
      <span className="text-lg leading-tight font-bold">{display} %</span>
      <span className="text-xs text-white/85"><span className="sr-only">du montant total </span>payé</span>
    </div>
  );
}

const breakdown = [
  ["ready", "bg-[#108575]"],
  ["pending", "bg-sky"],
  ["uncertain", "bg-gold"],
  ["blocked", "bg-crimson"],
] as const;

export function PaymentSummary({ overview, rewards }: { overview: PaymentOverview | null; rewards: boolean }) {
  const totals = overview?.totals;
  return (
    <section aria-labelledby="dashboard-payments" className="@container flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-xs">
      <div className="bg-[#203b78] px-5 py-5 text-white @sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="dashboard-payments" className="flex items-center gap-2 text-xl font-medium">
            <HugeiconsIcon icon={Wallet01Icon} className="size-5" strokeWidth={1.75} />Paiements
          </h2>
          <Link href={PAYMENT_OVERVIEW_PATH} className="inline-flex items-center gap-1 text-sm font-medium hover:underline focus-visible:outline-white">
            Voir le bilan <HugeiconsIcon icon={ArrowUpRight01Icon} className="size-4" />
          </Link>
        </div>
        <p className="mt-1 text-[13px] text-white/80">Cumul des paiements en production</p>
        {totals && (
          <div className="mt-4 flex items-center gap-5 @sm:gap-6">
            <PaidShare {...totals} />
            <div className="flex min-w-0 flex-1 flex-wrap gap-x-6 gap-y-2">
              {(["paid", "outstanding"] as const).map(state => (
                <Link key={state} href={`${PAYMENT_OVERVIEW_PATH}?state=${state}`} className="group grid min-w-0 gap-0.5 focus-visible:outline-white">
                  <span className="text-sm text-white/85 group-hover:underline">{paymentOverviewLabels[state]}</span>
                  <strong className="text-xl leading-tight font-medium tracking-tight tabular-nums @sm:text-2xl">{francs(totals[state])}</strong>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
      {totals ? (
        <ul className="grid flex-1 divide-y px-5 py-2 @sm:px-6">
          {breakdown.map(([state, color]) => (
            <li key={state}>
              <Link href={`${PAYMENT_OVERVIEW_PATH}?state=${state}`}
                className="-mx-2 flex h-full min-h-10 items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-muted hover:text-primary">
                <span className={cn("size-2 shrink-0 rounded-full", color)} />
                <span className="mr-auto">{paymentOverviewLabels[state]}</span>
                <span className="text-right font-medium tabular-nums">{francs(totals[state])}</span>
                <HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="flex-1 p-5 text-sm text-muted-foreground">Bilan des paiements indisponible.</p>}
      <Link href={rewards ? "/recompenses" : "/paiements/journal"}
        className="flex min-h-12 items-center justify-between gap-2 border-t px-5 text-sm font-medium text-primary hover:bg-accent focus-visible:-outline-offset-2 @sm:px-6">
        {rewards ? "Récompenses par déclarant" : "Journal des transactions"}
        <HugeiconsIcon icon={ArrowRight02Icon} className="size-4" strokeWidth={2} />
      </Link>
    </section>
  );
}

const AWAITING: Partial<Record<AccountRole, { status: string; label: string }>> = {
  CELLULE: { status: "controlled", label: "À viser" },
  CABINET: { status: "visaed", label: "À autoriser" },
  PAYMASTER: { status: "authorized", label: "À payer" },
};

export function RecentStatements({ items, role }: { items?: PaymentItem[]; role: AccountRole }) {
  const awaiting = AWAITING[role];
  return (
    <section aria-labelledby="dashboard-statements" className="min-w-0 rounded-2xl border bg-card px-5 py-5 shadow-xs">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="dashboard-statements" className="text-xl font-medium">Derniers états de paiement</h2>
        <Link href="/etats" className="text-sm font-medium text-primary hover:underline">Voir tout</Link>
      </div>
      {items?.length ? (
        <ul className="divide-y">
          {items.slice(0, 6).map(statement => {
            const action = !statement.direct && awaiting?.status === statement.status ? awaiting.label : null;
            return (
              <li key={statement.id}>
                <Link href={`/etats/${statement.id}`} className="-mx-2 flex flex-wrap items-center gap-2 rounded-md px-2 py-2.5 text-sm hover:bg-muted">
                  <span className="mr-auto grid min-w-0 justify-items-start gap-1">
                    <span className="ref break-all">{statement.reference}</span>
                    <Badge variant={statement.direct ? "secondary" : action ? "warning" : paymentStatusVariant(statement.status)}>
                      {statement.direct ? "Paiement par déclarant" : action ?? paymentStatusLabel(statement.status)}
                    </Badge>
                  </span>
                  <span className="font-medium tabular-nums">{francs(statement.total)}</span>
                  <HugeiconsIcon icon={ArrowRight01Icon} className="size-4 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <p className="text-sm text-muted-foreground">{items ? "Aucun état de paiement." : "États de paiement indisponibles."}</p>}
    </section>
  );
}
