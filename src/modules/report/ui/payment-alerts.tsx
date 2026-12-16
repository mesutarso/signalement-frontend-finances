"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export type PaymentHealth = {
  enabled: boolean; checkedAt: string | null; lastSuccess: string | null;
  failures: number; interruptedAt: string | null; stale: boolean; unconfirmed: number;
};

export function PaymentAlerts() {
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let wasDown = false;
    let errors = 0;
    let busy = false;
    async function check() {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const response = await fetch("/api/payment-health", {
          cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        });
        if (response.status === 401) { setNotice(""); return; }
        if (!response.ok) throw new Error();
        const health: PaymentHealth = await response.json();
        errors = 0;
        if (!health.enabled) { setNotice(""); return; }
        const message = health.interruptedAt ? "La réception des confirmations Araka est interrompue."
          : health.stale ? "Le contrôle des confirmations Araka est indisponible."
          : wasDown && !health.failures ? "La réception des confirmations Araka est rétablie." : "";
        const pending = health.unconfirmed > 0 ? health.unconfirmed + " versement(s) sans confirmation depuis plus de 15 minutes." : "";
        setNotice([message, pending].filter(Boolean).join(" "));
        wasDown = !!health.interruptedAt || health.stale;
      } catch {
        if (!controller.signal.aborted && ++errors >= 3) setNotice("Le suivi des paiements est indisponible.");
      } finally { busy = false; }
    }
    void check();
    const timer = window.setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return notice ? <div className="border-b bg-muted px-6 py-3 text-sm font-medium" role="alert">
    {notice} <Link href="/paiements/journal" className="underline underline-offset-4">Voir le journal des paiements</Link>
  </div> : null;
}
