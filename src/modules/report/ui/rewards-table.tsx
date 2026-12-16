"use client";

import Link from "next/link";
import { Dialog } from "@base-ui/react/dialog";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { DialogSurface } from "@/components/action-dialog";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { processRewards } from "@/modules/report/actions/transfer-payment";
import { formatDeclarantName } from "@/modules/report/model/report";
import { francs, type DeclarantReward } from "@/modules/report/model/reward";
import { sandboxTransferOperator, TRANSFER_OPERATORS, type TransferEnvironment } from "@/modules/report/model/transfer";

const blockers: Record<string, string> = {
  phone: "Numéro à vérifier",
  identity: "Identité à vérifier",
  duplicate: "Doublon à vérifier",
  suspended: "Paiements suspendus",
  pending: "Versement à confirmer",
};

type Target = { group: DeclarantReward; action: "pay" | "return" };
type Props = {
  groups: DeclarantReward[];
  environment: TransferEnvironment;
  configured: boolean;
  canPay: boolean;
  canReturn: boolean;
  canVerify: boolean;
  context: string;
};

function name(group: DeclarantReward) {
  return formatDeclarantName(group.name) ?? group.phone ?? "Déclarant non identifié";
}

function invoiceCount(count: number) {
  return `${count.toLocaleString("fr-FR")} facture${count > 1 ? "s" : ""}`;
}

export function PendingRewardsRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    function refresh() {
      if (!document.hidden) router.refresh();
    }
    const timer = window.setInterval(refresh, 10000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [active, router]);
  return null;
}

export function RewardsTable({ groups, environment, configured, canPay, canReturn, canVerify, context }: Props) {
  const [target, setTarget] = useState<Target | null>(null);
  const [quantity, setQuantity] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const lock = useRef(false);
  const sandbox = environment === "sandbox";
  const group = target?.group;
  const paying = target?.action === "pay";
  const operator = sandbox && group?.phone ? sandboxTransferOperator(group.phone) : undefined;

  const count = Number(quantity);
  const validCount = !!group && Number.isSafeInteger(count) && count > 0 && count <= group.due;
  const total = validCount ? group.amounts.slice(0, count).reduce((sum, amount) => sum + amount, 0) : 0;
  const tooLarge = total > 999999;

  function open(group: DeclarantReward, action: Target["action"]) {
    setError("");
    setMessage("");
    setQuantity(String(group.due));
    setTarget({ group, action });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target || lock.current || (paying && (!validCount || tooLarge))) return;
    const data = new FormData(event.currentTarget);
    const { reportId, version } = target.group;
    lock.current = true;
    setRunning(true);
    setError("");
    try {
      const result = await processRewards(paying
        ? { action: "pay", reportId, version, environment, count, operator: String(data.get("operator") ?? "") }
        : { action: "return", reportId, version, reason: String(data.get("reason") ?? "") });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setMessage(`${name(target.group)} · ${result.message}`);
      setTarget(null);
    } catch {
      setError("Résultat à confirmer. Actualisez la page avant de réessayer.");
    } finally {
      lock.current = false;
      setRunning(false);
    }
  }

  return <Dialog.Root open={!!target} onOpenChange={(open, event) => {
    if (!open && lock.current) event.cancel();
    else if (!open) setTarget(null);
  }}>
    <PendingRewardsRefresh active={!target && groups.some(item => item.pending > 0)} />
    {message && <Alert role="status"><AlertTitle>{message}</AlertTitle></Alert>}
    {groups.length > 0 && <Table aria-label="Récompenses par déclarant" className="max-md:block">
      <TableHeader className="bg-accent max-md:sr-only">
        <TableRow>
          <TableHead scope="col">Déclarant</TableHead>
          <TableHead scope="col" className="text-right">Validées non payées</TableHead>
          <TableHead scope="col" className="text-right">Montant à payer</TableHead>
          <TableHead scope="col" className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="max-md:block">
        {groups.map(item => {
          const outsideTest = canPay && sandbox && item.due > 0 && item.phone && !sandboxTransferOperator(item.phone);
          const blocker = item.blocker ? blockers[item.blocker] : outsideTest ? "Numéro hors test" : null;
          const toReturn = item.due + item.returned + item.duplicates;
          return <TableRow key={item.reportId} className="max-md:grid max-md:grid-cols-2 max-md:gap-3 max-md:p-4 max-md:[&>td]:border-0! max-md:[&>td]:p-0">
            <TableCell className="max-md:col-span-2">
              <p className="font-medium whitespace-normal wrap-anywhere">{name(item)}</p>
              {item.name && <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">{item.phone ?? "Numéro indisponible"}</p>}
              {blocker && <div className="mt-1">
                {item.blocker === "identity" && canVerify
                  ? <Link href={`/declarants?signalement=${item.reportId}`} className="text-xs text-primary underline underline-offset-2">{blocker}</Link>
                  : <Badge variant="warning">{blocker}</Badge>}
              </div>}
            </TableCell>
            <TableCell className="text-right tabular-nums max-md:text-left">
              <span className="block text-xs text-muted-foreground md:hidden">Validées non payées</span>
              {item.validated.toLocaleString("fr-FR")}
              <div className="text-xs text-muted-foreground">
                {item.pending > 0 && <p>{item.pending} en cours</p>}
                {item.reserved > 0 && <p>{item.reserved} dans un état</p>}
                {item.duplicates > 0 && <p>{item.duplicates} doublon{item.duplicates > 1 ? "s" : ""} à vérifier</p>}
                {item.returned > 0 && <p>{item.returned} en attente de renvoi</p>}
                {item.tested > 0 && <p>{item.tested} en test réussi</p>}
              </div>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              <span className="block text-xs text-muted-foreground md:hidden">Montant à payer</span>
              <strong>{francs(item.amount)}</strong>
              {item.due > 0 && <p className="text-xs text-muted-foreground">{invoiceCount(item.due)}</p>}
            </TableCell>
            <TableCell className="max-md:col-span-2">
              <div className="flex flex-wrap items-center justify-end gap-2 max-md:justify-start">
                <Button variant="ghost" size="sm" nativeButton={false}
                  render={<Link href={`${context}&examiner=${item.reportId}`} />}>Examiner</Button>
                {canReturn && toReturn > 0 && <Dialog.Trigger render={<Button size="sm" variant="outline" />}
                  onClick={() => open(item, "return")}>Renvoyer</Dialog.Trigger>}
                {canPay && item.due > 0 && <Dialog.Trigger disabled={!configured || !!blocker}
                  render={<Button size="sm" />} onClick={() => open(item, "pay")}>Payer</Dialog.Trigger>}
              </div>
            </TableCell>
          </TableRow>;
        })}
      </TableBody>
    </Table>}
    {group && <DialogSurface closeDisabled={running}
      title={paying ? sandbox ? "Confirmer le test de paiement" : "Confirmer le paiement" : "Renvoyer pour vérification"}
      description={name(group)}>
      <form className="grid gap-4" onSubmit={submit}>
        {paying ? <>
          <div className="grid gap-2">
            <label className="text-sm font-medium" htmlFor="invoice-count">Nombre de factures à payer</label>
            <div className="flex items-center gap-3">
              <Input id="invoice-count" type="number" inputMode="numeric" min={1} max={group.due} step={1} required
                disabled={running} value={quantity} onChange={event => setQuantity(event.target.value)}
                aria-describedby="invoice-order" className="w-24 tabular-nums" />
              <span className="text-sm text-muted-foreground">sur {group.due}</span>
              <Button type="button" size="sm" variant="outline" disabled={running || count === group.due}
                onClick={() => setQuantity(String(group.due))}>Toutes</Button>
            </div>
            <p className="text-xs text-muted-foreground" id="invoice-order">Les factures validées en premier sont payées en premier.</p>
          </div>
          <div className="grid gap-1 rounded-md bg-muted p-4" aria-live="polite">
            <p className="text-sm">{validCount ? invoiceCount(count) + " · un seul versement" : "Nombre de factures incorrect"}</p>
            <p className="text-2xl font-semibold tabular-nums">{validCount ? francs(total) : "—"}</p>
            {validCount && count < group.due && <p className="text-sm">Après confirmation, il restera {invoiceCount(group.due - count)} pour {francs(group.amount - total)}.</p>}
            <p className="text-sm tabular-nums">Mobile Money · {group.phone}</p>
          </div>
          {tooLarge && <Alert variant="destructive"><AlertTitle>Ce montant dépasse le plafond par versement. Diminuez le nombre de factures.</AlertTitle></Alert>}
          {sandbox && <p className="text-sm text-muted-foreground">Ce test ne verse aucun fonds et laisse les factures impayées.</p>}
          <label className="grid gap-2 text-sm font-medium">Opérateur
            <NativeSelect name="operator" defaultValue={operator ?? ""} required disabled={running}>
              <NativeSelectOption value="" disabled>Choisir un opérateur</NativeSelectOption>
              {TRANSFER_OPERATORS.filter(([key]) => !operator || key === operator).map(([key, label]) =>
                <NativeSelectOption key={key} value={key}>{label}</NativeSelectOption>)}
            </NativeSelect>
          </label>
        </> : <>
          <p className="text-sm leading-6">Ce renvoi remet {invoiceCount(group.due + group.returned + group.duplicates)} dans la liste « À vérifier ».
            Le paiement attendra une nouvelle validation de chaque dossier.</p>
          <label className="grid gap-2 text-sm font-medium">Motif du renvoi
            <textarea name="reason" required maxLength={500} rows={4} disabled={running}
              className="w-full rounded-md border border-input bg-card p-3 font-normal" />
          </label>
        </>}
        {error && <Alert variant="destructive"><AlertTitle>{error}</AlertTitle></Alert>}
        <div className="flex flex-wrap justify-end gap-2">
          <Dialog.Close disabled={running} render={<Button type="button" variant="outline" />}>Annuler</Dialog.Close>
          <Button type="submit" disabled={running || (paying && (!validCount || tooLarge))}>{running ? "Enregistrement…" : !paying ? "Confirmer le renvoi"
            : sandbox ? "Lancer le test" : validCount ? `Payer ${francs(total)}` : "Payer"}</Button>
        </div>
      </form>
    </DialogSurface>}
  </Dialog.Root>;
}
