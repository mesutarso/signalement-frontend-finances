import { PaymentLimits, type Budget } from "@/modules/report/ui/payment-limits";
import type { PaymentHealth } from "@/modules/report/ui/payment-alerts";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { FilterBar } from "@/components/filter-bar";
import { Figure, Figures } from "@/components/figures";
import { LedgerEmpty } from "@/components/ledger";
import { Page, PageHeader, PageSection, PageSkeleton } from "@/components/page";
import { RefreshButton } from "@/components/refresh-button";
import { TablePagination } from "@/components/table-pagination";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { readJson } from "@/lib/api";
import { can } from "@/modules/access/model/account";
import { readCurrentAccount } from "@/modules/access/queries/read-current-account";
import { pageIndex, type ListPage } from "@/modules/report/model/administration";
import { francs } from "@/modules/report/model/reward";
import { TRANSFER_OPERATORS } from "@/modules/report/model/transfer";
import { TransferCheckForm, TransferRetryForm } from "@/modules/report/ui/transfer-forms";

const JOURNAL = "/paiements/journal";
const ENVIRONMENTS = { sandbox: "Sandbox", production: "Production" } as const;
const STATUSES = { paid: "Versé", failed: "Refusé", pending: "En attente", unknown: "À rapprocher" } as const;
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Kinshasa" });
const smsStates: Record<string, string> = {
  queued: "En file", sending: "En cours", accepted: "Soumis à Unikron", failed: "Échec", unknown: "À vérifier", cancelled: "Annulé",
};
const ERRORS: Record<string, string> = {
  declined: "Refusé par l’opérateur", authentication: "Authentification Araka refusée", "circuit-open": "Service temporairement indisponible",
  busy: "Service occupé", "provider-unavailable": "Opérateur temporairement indisponible", "invalid-order": "Ordre invalide",
  "authentication-unavailable": "Connexion à Araka temporairement indisponible",
  "proof-incomplete": "Araka n’a pas fourni tous les détails du versement",
  "proof-mismatch": "Les détails fournis par Araka diffèrent de l’ordre autorisé",
  "provider-transaction-reused": "Cette référence Araka correspond déjà à un autre versement",
  "payment-beneficiary": "Le bénéficiaire a changé ou ne peut plus être payé",
  "payment-amount": "Le montant autorisé a changé",
};

type Environment = keyof typeof ENVIRONMENTS;
type Status = keyof typeof STATUSES;
type Entry = {
  id: string; rewardId: string; statementId: string; statementReference: string; reference: string | null; transactionId: string | null;
  batchId: string | null; provider: string; amount: number; state: Status | "submitting" | "queued" | "blocked"; code: string | null; startedAt: string; updatedAt: string;
  lastCheckedAt?: string | null; providerReason?: string | null; readySms?: string | null; paidSms?: string | null; retryable: boolean;
};
type Monitoring = {
  budget: Budget | null; webhook: PaymentHealth | null;
  operators: { operator: string; paid: number; pending: number; refused: number; uncertain: number }[];
  overdueTransfers: number; smsIssues: number; dueAmount: number | null;
  balance: { available: number | null; reserved: number | null; code: string; low: boolean; checkedAt: string } | null;
};
type Journal = {
  environment: Environment; activeEnvironment: Environment; configured: boolean; counts: Record<Status, number>; entries: ListPage<Entry>;
  monitoring?: Monitoring;
};

export default function JournalPage({ searchParams }: PageProps<"/paiements/journal">) {
  return <Suspense fallback={<PageSkeleton />}><PaymentJournal searchParams={searchParams} /></Suspense>;
}

async function PaymentJournal({ searchParams }: Pick<PageProps<"/paiements/journal">, "searchParams">) {
  const account = await readCurrentAccount();
  if (!account) redirect("/connexion");
  if (!can(account, "payment.read")) redirect("/signalements");
  const params = await searchParams;
  const status = typeof params.status === "string" && Object.hasOwn(STATUSES, params.status) ? params.status : "";
  const environment = typeof params.environment === "string" && Object.hasOwn(ENVIRONMENTS, params.environment) ? params.environment : "";
  const reward = typeof params.historique === "string" && UUID.test(params.historique) ? params.historique : "";
  const batchId = typeof params.lot === "string" && UUID.test(params.lot) ? params.lot : "";
  const query = new URLSearchParams({ page: String(pageIndex(params.page)) });
  if (status) query.set("status", status);
  if (environment) query.set("environment", environment);
  const journal = await readJson<Journal>(`/api/payment-transfers/journal?${query}`).catch(() => null);
  const [attempts, batch] = await Promise.all([
    journal && reward ? readJson<Entry[]>(
      `/api/payment-transfers/journal/history?environment=${journal.environment}&rewardId=${reward}`).catch(() => null) : null,
    journal && batchId ? readJson<Entry[]>(
      `/api/payment-transfers/journal/batch?environment=${journal.environment}&id=${batchId}`).catch(() => null) : null,
  ]);

  if (journal) query.set("page", String(journal.entries.page));
  const enabled = journal?.configured && journal.environment === journal.activeEnvironment;
  const canRetry = enabled && can(account, "payment.execute");
  const canCheck = enabled && can(account, "payment.check");
  const back = can(account, "report.read") ? { href: "/paiements", label: "Paiements" } : { href: "/etats", label: "États de paiement" };

  return <Page>
    <PageHeader title="Journal des transactions Araka" back={back} actions={<RefreshButton />} />
    {!journal ? <Alert variant="destructive"><AlertTitle>Le journal des transactions est indisponible.</AlertTitle></Alert> : <>
      <Figures>
        <Figure compact label="Versés" value={journal.counts.paid.toLocaleString("fr-FR")} />
        <Figure compact label="Refusés" value={journal.counts.failed.toLocaleString("fr-FR")} />
        <Figure compact label="En attente" value={journal.counts.pending.toLocaleString("fr-FR")} />
        <Figure compact label="À rapprocher" value={journal.counts.unknown.toLocaleString("fr-FR")}
          href={`${JOURNAL}?environment=${journal.environment}&status=unknown`} />
      </Figures>
      {journal.monitoring ? <MonitoringSummary admin={account?.role === "ADMINISTRATOR"} monitoring={journal.monitoring} /> : null}
      <FilterBar key={`${journal.environment}:${status}`} action={JOURNAL} label="Filtres du journal des transactions"
        clearHref={status || environment && environment !== journal.activeEnvironment ? JOURNAL : undefined}
        secondary={<Field>
          <FieldLabel htmlFor="journal-status">Statut</FieldLabel>
          <NativeSelect id="journal-status" name="status" defaultValue={status} className="w-full">
            <NativeSelectOption value="">Tous les statuts</NativeSelectOption>
            {Object.entries(STATUSES).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
          </NativeSelect>
        </Field>}>
        <Field className="max-w-sm">
          <FieldLabel htmlFor="journal-environment">Environnement</FieldLabel>
          <NativeSelect id="journal-environment" name="environment" defaultValue={journal.environment} className="w-full">
            {Object.entries(ENVIRONMENTS).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
      </FilterBar>
      <PageSection title="Dernier versement par récompense">
        {!journal.entries.items.length ? <LedgerEmpty>Aucun versement pour ces filtres.</LedgerEmpty> : <>
          <Table aria-label="Transactions de récompense">
            <TableHeader><TableRow>
              <TableHead>État de paiement</TableHead><TableHead>Référence Araka</TableHead><TableHead>Montant</TableHead>
              <TableHead>Opérateur</TableHead><TableHead>Statut</TableHead><TableHead>Dernière vérification</TableHead><TableHead>Actions</TableHead>
            </TableRow></TableHeader>
            <TableBody>{journal.entries.items.map(entry => {
              const history = new URLSearchParams(query);
              history.set("historique", entry.rewardId);
              const batch = new URLSearchParams(query);
              if (entry.batchId) batch.set("lot", entry.batchId);
              return <TableRow key={entry.id}>
                <TableCell><Link href={`/etats/${entry.statementId}`} className="font-medium text-primary hover:underline">{entry.statementReference}</Link></TableCell>
                <TableCell className="whitespace-nowrap">{entry.reference}
                  {entry.transactionId ? <div className="text-xs text-muted-foreground">{entry.transactionId}</div> : null}
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">{francs(entry.amount)}</TableCell>
                <TableCell>{operator(entry.provider)}</TableCell>
                <TableCell><TransactionStatus entry={entry} /></TableCell>
                <TableCell className="whitespace-nowrap">{entry.lastCheckedAt ? date.format(new Date(entry.lastCheckedAt)) : "—"}</TableCell>
                <TableCell><div className="flex flex-wrap gap-2">
                  <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={`${JOURNAL}?${history}#historique`} />}>Historique</Button>
                  {entry.batchId ? <Link href={`${JOURNAL}?${batch}#lot`} className="self-center text-sm text-primary hover:underline">Lot</Link> : null}
                  {canRetry && entry.retryable ? <TransferRetryForm key={entry.id} id={entry.id} statementId={entry.statementId} /> : null}
                  {canCheck && (entry.state === "unknown" || entry.state === "pending" || entry.state === "submitting")
                    ? <TransferCheckForm id={entry.id} statementId={entry.statementId} /> : null}
                </div></TableCell>
              </TableRow>;
            })}</TableBody>
          </Table>
          <TablePagination page={journal.entries.page} size={journal.entries.size} total={journal.entries.total} label="Pagination du journal des transactions" />
        </>}
      </PageSection>
      {reward ? <AttemptHistory id="historique" title="Historique des tentatives" entries={attempts} query={query}
        empty="Aucune tentative Araka pour cette récompense." /> : null}
      {batchId ? <AttemptHistory id="lot" title="Suivi du lot" entries={batch} query={query}
        empty="Aucun versement enregistré pour ce lot dans cet environnement." /> : null}
    </>}
  </Page>;
}

function AttemptHistory({ id, title, entries, query, empty }: {
  id: string;
  title: string;
  entries: Entry[] | null;
  query: URLSearchParams;
  empty: string;
}) {
  return <div id={id} className="scroll-mt-20">
    <PageSection title={title} actions={<Link href={`${JOURNAL}?${query}`} className="text-sm text-primary hover:underline">Fermer</Link>}>
      {!entries ? <Alert variant="destructive"><AlertTitle>Le détail des versements est indisponible.</AlertTitle></Alert>
        : !entries.length ? <LedgerEmpty>{empty}</LedgerEmpty> : <>
          {id === "lot" ? <p className="text-sm tabular-nums">
            {entries.length} versements · {francs(entries.reduce((total, entry) => total + entry.amount, 0))}
          </p> : null}
          <Table aria-label={title}>
            <TableHeader><TableRow>
              <TableHead>Début</TableHead><TableHead>Références</TableHead><TableHead>Montant</TableHead>
              <TableHead>Opérateur</TableHead><TableHead>Statut</TableHead><TableHead>Dernière vérification</TableHead>
            </TableRow></TableHeader>
            <TableBody>{entries.map(entry => <TableRow key={entry.id}>
              <TableCell className="whitespace-nowrap">{date.format(new Date(entry.startedAt))}</TableCell>
              <TableCell><Link href={`/etats/${entry.statementId}`} className="text-primary hover:underline">{entry.statementReference}</Link>
                {entry.reference ? <p>{entry.reference}</p> : null}{entry.transactionId ? <p className="text-xs text-muted-foreground">{entry.transactionId}</p> : null}
              </TableCell>
              <TableCell className="tabular-nums">{francs(entry.amount)}</TableCell>
              <TableCell>{operator(entry.provider)}</TableCell>
              <TableCell><TransactionStatus entry={entry} /></TableCell>
              <TableCell className="whitespace-nowrap">{entry.lastCheckedAt ? date.format(new Date(entry.lastCheckedAt)) : "—"}</TableCell>
            </TableRow>)}</TableBody>
          </Table>
        </>}
    </PageSection>
  </div>;
}

function operator(provider: string) {
  return TRANSFER_OPERATORS.find(([code]) => code === provider.toLowerCase())?.[1] ?? provider;
}

function MonitoringSummary({ monitoring, admin }: { monitoring: Monitoring; admin: boolean }) {
  const { budget, webhook, balance, dueAmount, overdueTransfers, smsIssues, operators } = monitoring;
  return <PageSection title="Suivi des paiements">
    {budget ? <>
      <Figures>
        <Figure compact label="Plafond journalier" value={francs(budget.daily)} note="Minuit à minuit · Kinshasa" />
        <Figure compact label="Plafond par lot" value={francs(budget.batch)} />
        <Figure compact label="Déjà engagé" value={francs(budget.committed)} note="Ordres en attente inclus" />
        <Figure compact label="Disponible aujourd’hui" value={francs(budget.remaining)} signal={budget.remaining === 0} />
      </Figures>
      {admin ? <PaymentLimits budget={budget} /> : null}
    </> : null}
    {webhook?.enabled ? <p className="text-sm">
      <strong>Réception des confirmations Araka</strong> · {webhook.interruptedAt ? "Interrompue" : webhook.stale ? "Contrôle indisponible" : webhook.failures ? "Nouvelle vérification en cours" : "Opérationnelle"}
      {webhook.lastSuccess ? <span className="text-muted-foreground"> · Dernier contrôle réussi le {date.format(new Date(webhook.lastSuccess))}</span> : null}
    </p> : null}
    {balance || dueAmount !== null ? <Figures>
      {dueAmount !== null ? <Figure compact label="Montant autorisé restant" value={francs(dueAmount)} /> : null}
      {balance ? <Figure compact label="Solde Araka disponible" value={balance.available !== null ? francs(balance.available) : "Indisponible"} /> : null}
      {balance?.reserved != null ? <Figure compact label="Solde réservé" value={francs(balance.reserved)} /> : null}
    </Figures> : null}
    {balance?.low ? <Alert variant="destructive"><AlertTitle>Solde Araka sous le seuil configuré</AlertTitle></Alert> : null}
    {balance?.code === "authentication" || balance?.code === "unavailable" ? <Alert variant="destructive">
      <AlertTitle>{balance.code === "authentication" ? "Authentification Araka refusée" : "Solde Araka indisponible"}</AlertTitle>
    </Alert> : null}
    {overdueTransfers > 0 || smsIssues > 0 ? <Alert>
      <AlertTitle>
        {overdueTransfers > 0 ? `${overdueTransfers} versement(s) à suivre depuis plus de 30 min. ` : ""}
        {smsIssues > 0 ? `${smsIssues} SMS à vérifier.` : ""}
      </AlertTitle>
    </Alert> : null}
    {operators.length ? <Table aria-label="Montants par opérateur">
      <TableHeader><TableRow><TableHead>Opérateur</TableHead><TableHead>Versés</TableHead><TableHead>En attente</TableHead>
        <TableHead>Refusés</TableHead><TableHead>À rapprocher</TableHead></TableRow></TableHeader>
      <TableBody>{operators.map(item => <TableRow key={item.operator}>
        <TableCell>{operator(item.operator)}</TableCell><TableCell>{francs(item.paid)}</TableCell>
        <TableCell>{francs(item.pending)}</TableCell><TableCell>{francs(item.refused)}</TableCell>
        <TableCell>{francs(item.uncertain)}</TableCell>
      </TableRow>)}</TableBody>
    </Table> : null}
  </PageSection>;
}

function TransactionStatus({ entry }: { entry: Entry }) {
  const state = entry.state === "submitting" || entry.state === "queued" ? "pending"
    : entry.state === "blocked" ? "failed" : entry.state;
  const detail = (entry.code ? ERRORS[entry.code] : null) ?? (state === "failed" ? "Le versement a échoué." : null);
  return <>
    <Badge variant={state === "paid" ? "success" : state === "failed" ? "destructive" : "secondary"}>
      {entry.state === "queued" ? "En file d’envoi" : entry.state === "blocked" ? "Bloqué" : STATUSES[state]}
    </Badge>
    {detail ? <p className="mt-1 text-xs text-muted-foreground">{detail}</p> : null}
    {entry.providerReason ? <p className="mt-1 text-xs text-muted-foreground">{entry.providerReason}</p> : null}
    {entry.readySms ? <p className="mt-1 text-xs text-muted-foreground">SMS autorisation · {smsStates[entry.readySms]}</p> : null}
    {entry.paidSms ? <p className="mt-1 text-xs text-muted-foreground">SMS paiement · {smsStates[entry.paidSms]}</p> : null}
  </>;
}
