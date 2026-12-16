"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { configureLimits } from "../actions/transfer-payment";

export type Budget = { daily: number; batch: number; revision: number; committed: number; remaining: number };

export function PaymentLimits({ budget }: { budget: Budget }) {
  const [message, action, pending] = useActionState(configureLimits, null);
  return <details className="text-sm">
    <summary className="w-fit cursor-pointer font-medium underline underline-offset-4">Modifier les plafonds</summary>
    <form action={action} className="mt-4 flex flex-wrap items-end gap-4" key={budget.revision}>
      <input type="hidden" name="revision" value={budget.revision} />
      <Field className="w-52">
        <FieldLabel htmlFor="daily">Par jour (CDF)</FieldLabel>
        <Input id="daily" name="daily" type="number" min={1} step={1} required defaultValue={budget.daily} />
      </Field>
      <Field className="w-52">
        <FieldLabel htmlFor="batch">Par lot (CDF)</FieldLabel>
        <Input id="batch" name="batch" type="number" min={1} step={1} required defaultValue={budget.batch} />
      </Field>
      <Button type="submit" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</Button>
    </form>
    <p className="mt-3 text-muted-foreground">Les nouveaux plafonds s’appliquent aux prochains ordres. Les montants déjà engagés restent déduits du budget du jour.</p>
    <p role="status" className="mt-2">{message}</p>
  </details>;
}
