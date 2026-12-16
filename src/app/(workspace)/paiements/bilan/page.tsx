import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FilterBar, FilterDateRange } from "@/components/filter-bar";
import { LedgerEmpty } from "@/components/ledger";
import { Page, PageHeader, PageSection, PageSkeleton } from "@/components/page";
import { RefreshButton } from "@/components/refresh-button";
import { TablePagination } from "@/components/table-pagination";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { readJson } from "@/lib/api";
import { can } from "@/modules/access/model/account";
import { readCurrentAccount } from "@/modules/access/queries/read-current-account";
import { francs } from "@/modules/report/model/reward";
import { PAYMENT_OVERVIEW_PATH, PaymentOverviewFigures, paymentOverviewLabels, type PaymentOverview, type PaymentOverviewState } from "@/modules/report/ui/payment-overview";

const regimes = { standard: "Ordinaire", exception: "Régime d’exception" };

function dateFilter(value: string | string[] | undefined): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : "";
}

export default function PaymentOverviewPage({ searchParams }: PageProps<"/paiements/bilan">) {
  return <Suspense fallback={<PageSkeleton />}><Overview searchParams={searchParams} /></Suspense>;
}

async function Overview({ searchParams }: Pick<PageProps<"/paiements/bilan">, "searchParams">) {
  const account = await readCurrentAccount();
  if (!account) redirect("/connexion");
  if (!can(account, "payment.read")) redirect("/");
  const params = await searchParams;
  const from = dateFilter(params.from);
  const to = dateFilter(params.to);
  const regime = typeof params.regime === "string" && Object.hasOwn(regimes, params.regime) ? params.regime : "";
  const state: PaymentOverviewState = typeof params.state === "string" && Object.hasOwn(paymentOverviewLabels, params.state)
    ? params.state as PaymentOverviewState : "outstanding";
  const number = Number(params.page ?? 0);
  const page = Number.isSafeInteger(number) && number >= 0 && number <= 2147483647 ? number : 0;
  const filters = new URLSearchParams();
  if (from) filters.set("from", from);
  if (to) filters.set("to", to);
  if (regime) filters.set("regime", regime);
  const query = new URLSearchParams(filters);
  query.set("state", state);
  query.set("page", String(page));
  const invalidPeriod = Boolean(from && to && from > to);
  const data = invalidPeriod ? null : await readJson<PaymentOverview>(`/api/payment-transfers/overview?${query}`).catch(() => null);

  return <Page>
    <PageHeader title="Bilan des paiements" description="Versements de production et montants dus par date de dépôt du dossier"
      back={{ href: "/", label: "Tableau de bord" }} actions={<RefreshButton />} />
    <FilterBar action={PAYMENT_OVERVIEW_PATH} label="Filtres du bilan" clearHref={filters.size ? `${PAYMENT_OVERVIEW_PATH}?state=${state}` : undefined}
      secondary={<Field><FieldLabel htmlFor="payment-regime">Régime</FieldLabel>
        <NativeSelect id="payment-regime" name="regime" defaultValue={regime}>
          <NativeSelectOption value="">Tous</NativeSelectOption>
          {Object.entries(regimes).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
        </NativeSelect>
      </Field>}>
      <input type="hidden" name="state" value={state} />
      <FilterDateRange legend="Date de dépôt du dossier" from={{ name: "from", value: from }} to={{ name: "to", value: to }} />
    </FilterBar>
    {!data ? <Alert variant="destructive"><AlertTitle>{invalidPeriod ? "La date de début doit précéder la date de fin." : "Le bilan des paiements est indisponible."}</AlertTitle></Alert> : <>
      <PaymentOverviewFigures totals={data.totals} filters={filters.toString()} />
      <PageSection title={paymentOverviewLabels[state]}>
        {!data.entries?.items.length ? <LedgerEmpty>Aucune récompense pour ces filtres.</LedgerEmpty> : <>
          <Table aria-label={paymentOverviewLabels[state]}>
            <TableHeader><TableRow>
              <TableHead>Dossier</TableHead><TableHead>Régime</TableHead><TableHead>Situation</TableHead>
              <TableHead>Récompense</TableHead><TableHead>Payé</TableHead><TableHead>Reste</TableHead><TableHead>Suivi</TableHead>
            </TableRow></TableHeader>
            <TableBody>{data.entries.items.map(item => <TableRow key={item.id}>
              <TableCell>{can(account, "report.read") ? <Link href={`/signalements/${item.reportId}`} className="text-primary hover:underline">
                {item.reportReference}</Link> : item.reportReference}</TableCell>
              <TableCell>{regimes[item.regime]}</TableCell>
              <TableCell>{item.state === "closed" ? "Clôturé" : paymentOverviewLabels[item.state]}</TableCell>
              <TableCell className="tabular-nums">{francs(item.amount)}</TableCell>
              <TableCell className="tabular-nums">{francs(item.paid)}</TableCell>
              <TableCell className="tabular-nums">{francs(item.outstanding)}</TableCell>
              <TableCell><Link href={`/paiements/journal?environment=production&historique=${item.id}#historique`}
                className="text-primary hover:underline">Historique</Link></TableCell>
            </TableRow>)}</TableBody>
          </Table>
          <TablePagination page={data.entries.page} size={data.entries.size} total={data.entries.total} label="Pagination du bilan" />
        </>}
      </PageSection>
    </>}
  </Page>;
}
