import { can } from "@/modules/access/model/account";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { readJson } from "@/lib/api";
import { readCurrentAccount } from "@/modules/access/queries/read-current-account";
import { reportedAtLabel } from "@/modules/report/model/report";
import { ModelForm } from "@/modules/report/ui/model-form";
import { MessageForm } from "@/modules/report/ui/reference-forms";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Page, PageHeader, PageSection, PageSkeleton } from "@/components/page";
import { ActionDialog } from "@/components/action-dialog";
import { Ledger, LedgerEmpty, LedgerItem } from "@/components/ledger";
import { Badge } from "@/components/ui/badge";
import { SendMessageForm, TestSmsForm } from "@/modules/report/ui/send-message-form";

type Item = { id: string; kind: string; body: string; preparedAt: string; status: string; sentAt: string | null; deliveryCode: string | null };
type Page = { items: Item[]; page: number; size: number; total: number };
type Model = { kind: string; body: string; recordedAt: string };
type Models = {
  models: Model[];
  smsLimit: number;
  sms?: { production: boolean; configured: boolean; apiVersion: string | null };
};

const STATUS: Record<string, string> = { prepared: "À envoyer", sending: "En cours", accepted: "Transmis", failed: "Échec", unknown: "À confirmer" };
const KINDS: Record<string, string> = {
  photo: "Ancienne demande de photo",
  payout: "Numéro de paiement",
  reexamination: "Réexamen traité",
  situation: "Situation mise à jour",
};

export default function MessagesPage() {
  return <Suspense fallback={<PageSkeleton />}><Messages /></Suspense>;
}

async function Messages() {
  const account = await readCurrentAccount();
  if (!account) {
    redirect("/connexion");
  }
  if (!can(account, "message.read")) {
    redirect("/signalements");
  }
  const messages = await readJson<Page>("/api/declarant-messages?page=0").catch(() => null);
  const models = await readJson<Models>("/api/document-models").catch(() => null);
  const canPrepare = can(account, "message.prepare");
  const canTest = can(account, "sms.test");
  const sms = models?.sms;
  const smsStatus = canTest && sms
    ? sms.configured
      ? `Unikron ${sms.apiVersion} · ${sms.production ? "Mode production" : "Mode test"}`
      : "Service SMS indisponible"
    : undefined;
  return (
    <Page className="max-w-6xl">
      <PageHeader
        title="SMS aux déclarants"
        description={smsStatus}
        actions={canPrepare ? (
          <>
            {canTest && !sms?.production ? <TestSmsForm /> : null}
            <ActionDialog label="Préparer un message" title="Préparer un message" variant="default"><MessageForm /></ActionDialog>
          </>
        ) : undefined}
      />
      {!messages ? <Alert variant="destructive"><AlertTitle>Les messages sont indisponibles. Actualisez la page.</AlertTitle></Alert> : messages.items.length === 0 ? <LedgerEmpty>Aucun message préparé.</LedgerEmpty> : (
        <Ledger>
          {messages.items.map((item) => (
            <LedgerItem key={item.id} title={KINDS[item.kind] ?? item.kind} meta={`Préparé le ${reportedAtLabel(item.preparedAt)}`}
              status={<Badge variant={item.status === "accepted" ? "success" : item.status === "failed" ? "destructive" : "outline"}>{STATUS[item.status] ?? item.status}</Badge>}>
              <p className="[overflow-wrap:anywhere]">{item.body}</p>
              {item.sentAt ? <p className="text-sm text-muted-foreground">Transmis le {reportedAtLabel(item.sentAt)}</p> : null}
              {canPrepare && item.kind !== "photo" && ["prepared", "failed"].includes(item.status) ? <SendMessageForm messageId={item.id} /> : null}
            </LedgerItem>
          ))}
        </Ledger>
      )}
      {models && models.models.length > 0 ? (
        <PageSection title="Modèles en vigueur">
          <Ledger>
            {models.models.map((model) => (
              <LedgerItem key={model.kind} title={KINDS[model.kind] ?? model.kind} className="py-3.5"
                action={canPrepare ? <ActionDialog label="Modifier" ariaLabel={`Modifier : ${KINDS[model.kind] ?? model.kind}`} title={KINDS[model.kind] ?? model.kind} size="sm"><ModelForm kind={model.kind} body={model.body} /></ActionDialog> : undefined}>
                <p className="[overflow-wrap:anywhere]">{model.body}</p>
              </LedgerItem>
            ))}
          </Ledger>
        </PageSection>
      ) : null}
    </Page>
  );
}
