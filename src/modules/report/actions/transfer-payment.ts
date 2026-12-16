"use server";

import { revalidatePath } from "next/cache";
import { writeJson } from "@/lib/api";
import { can } from "@/modules/access/model/account";
import { readCurrentAccount } from "@/modules/access/queries/read-current-account";
import { TRANSFER_OPERATORS, transferLabel, type PaymentTransfer, type TransferEnvironment } from "@/modules/report/model/transfer";

const UUID = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
type Feedback = { message: string; terminal?: boolean; requestId?: string } | null;

function refreshPaymentViews(statementId?: string) {
  revalidatePath("/");
  revalidatePath("/etats");
  revalidatePath("/paiements");
  revalidatePath("/paiements/journal");
  revalidatePath("/recompenses");
  if (statementId && UUID.test(statementId)) revalidatePath(`/etats/${statementId}`);
}

type RewardAction = { reportId: string; version: string } & (
  | { action: "pay"; environment: TransferEnvironment; operator: string; count: number }
  | { action: "return"; reason: string }
);

export async function processRewards(input: RewardAction) {
  const account = await readCurrentAccount();
  const paying = input.action === "pay";
  if (!can(account, "payment.execute") && (input.action !== "return" || !can(account, "reward.approve"))) {
    return { ok: false, message: "Cette action n’est pas autorisée." };
  }
  if (!UUID.test(input.reportId) || !/^[a-f0-9]{64}$/.test(input.version)) {
    return { ok: false, message: "Actualisez la liste des récompenses." };
  }
  if (paying && (!Number.isSafeInteger(input.count) || input.count < 1)) {
    return { ok: false, message: "Vérifiez le nombre de factures à payer." };
  }
  if (paying && (!["sandbox", "production"].includes(input.environment)
    || !TRANSFER_OPERATORS.some(([key]) => key === input.operator))) {
    return { ok: false, message: "Vérifiez l’opérateur de paiement." };
  }
  if (!paying && (!input.reason.trim() || input.reason.length > 500)) {
    return { ok: false, message: "Indiquez le motif du renvoi en 500 caractères maximum." };
  }
  const body = paying ? { version: input.version, operator: input.operator, environment: input.environment, count: input.count }
    : { version: input.version, reason: input.reason.trim() };
  try {
    const path = `/api/rewards/declarants/${input.reportId}/${paying ? "pay" : "return"}`;
    const result = await writeJson<{ reference: string }>(path, "POST", body);
    if (!result.ok) return { ok: false, message: result.message };
    refreshPaymentViews();
    revalidatePath("/declarants");
    revalidatePath("/paiements/bilan");
    if (!paying) {
      revalidatePath("/signalements");
      revalidatePath("/dossiers-valides");
      revalidatePath("/paiements/renvois");
    }
    return { ok: true, message: paying
      ? `${input.environment === "sandbox" ? "Test" : "Versement"} enregistré en file d’envoi · ${result.body?.reference ?? ""}`
      : "Les dossiers ont été renvoyés pour vérification dans « Factures renvoyées »." };
  } catch {
    return { ok: false, message: paying
      ? "Envoi à confirmer. Vérifiez le journal des transactions avant toute nouvelle tentative."
      : "Renvoi à confirmer. Actualisez les signalements." };
  }
}

export async function transferPayment(_current: Feedback, data: FormData): Promise<Feedback> {
  const account = await readCurrentAccount();
  const test = data.get("test") === "true";
  if (!account || (test ? account.role !== "ADMINISTRATOR" : account.role !== "PAYMASTER")) return { message: "Cette action n’est pas autorisée." };
  const requestId = String(data.get("requestId") ?? "");
  const statementId = String(data.get("statementId") ?? "");
  const lineId = String(data.get("lineId") ?? "");
  const operator = String(data.get("operator") ?? "");
  if (!UUID.test(requestId) || !["mpesa", "airtel", "orange", "afrimoney"].includes(operator)) return { message: "Choisissez un moyen de paiement." };
  if (!test && (!UUID.test(statementId) || !UUID.test(lineId))) return { message: "Ligne de paiement introuvable." };
  const body = test ? { requestId, operator, phone: String(data.get("phone") ?? "") } : { requestId, operator, lineId };
  try {
    const response = await writeJson<PaymentTransfer>(test ? "/api/payment-transfers/tests" : `/api/payment-statements/${statementId}/transfers`, "POST", body);
    if (!response.ok) return { message: response.message };
    refreshPaymentViews(statementId);
    return { message: response.body ? transferLabel(response.body) : "Demande enregistrée.", terminal: response.body?.state === "paid", requestId };
  } catch {
    // Keep the form's request ID. Repeating it only reads the already reserved order.
    return { message: "Résultat à confirmer. Vérifiez le statut avant un nouvel envoi." };
  }
}

export async function checkTransfer(_current: string | null, data: FormData): Promise<string | null> {
  if (!can(await readCurrentAccount(), "payment.check")) return "Cette action n’est pas autorisée.";
  const id = String(data.get("transferId") ?? "");
  const statementId = String(data.get("statementId") ?? "");
  if (!UUID.test(id)) return "Versement introuvable.";
  try {
    const response = await writeJson<PaymentTransfer>(`/api/payment-transfers/${id}/checks`, "POST");
    if (!response.ok) return response.message;
    refreshPaymentViews(statementId);
    return response.body ? transferLabel(response.body) : "Statut actualisé.";
  } catch { return "Le statut est indisponible. Réessayez la vérification."; }
}

export async function retryFailedTransfer(_current: string | null, data: FormData): Promise<string> {
  if (!can(await readCurrentAccount(), "payment.execute")) return "Cette action n’est pas autorisée.";
  const id = String(data.get("transferId") ?? "");
  const statementId = String(data.get("statementId") ?? "");
  if (!UUID.test(id)) return "Versement introuvable.";
  try {
    const response = await writeJson<PaymentTransfer>(`/api/payment-transfers/${id}/retry`, "POST");
    refreshPaymentViews(statementId);
    if (!response.ok) return response.message;
    return response.body ? transferLabel(response.body) : "Relance enregistrée.";
  } catch {
    refreshPaymentViews(statementId);
    return "Résultat à confirmer. Consultez le journal avant de relancer.";
  }
}

export async function configureLimits(_: string | null, data: FormData): Promise<string> {
  if ((await readCurrentAccount())?.role !== "ADMINISTRATOR") return "Cette action est réservée à l’administrateur.";
  const daily = Number(data.get("daily"));
  const batch = Number(data.get("batch"));
  const revision = Number(data.get("revision"));
  if (![daily, batch, revision].every(Number.isSafeInteger) || batch < 1 || daily < batch || revision < 0) {
    return "Saisissez des montants entiers positifs. Un lot doit tenir dans le plafond du jour.";
  }
  try {
    const response = await writeJson("/api/payment-transfers/limits", "POST", { daily, batch, revision });
    if (!response.ok) return response.message;
    revalidatePath("/paiements/journal");
    return "Plafonds enregistrés.";
  } catch {
    return "Enregistrement à vérifier. Actualisez le journal.";
  }
}
