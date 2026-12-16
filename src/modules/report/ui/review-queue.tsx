"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { startReview, updateReview } from "@/modules/report/actions/review-queue";
import type { ReviewSession } from "@/modules/report/model/review-queue";

type ReviewTarget = { id: string; href: string; session?: ReviewSession; returned?: boolean };

export function ReviewRow({ id, href, session, returned = false }: ReviewTarget) {
  const tone = !session ? "text-success" : session.mine ? "text-primary" : "text-warning";
  return <div className="grid justify-items-end gap-1.5">
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-normal ${tone}`}>
      <span className="size-1.5 shrink-0 rounded-full bg-current" />
      {!session ? "Disponible" : session.mine ? "Mon traitement" : `En traitement par ${session.agent}`}
    </span>
    {session ? (
      <Button size="sm" nativeButton={false} variant={session.mine ? "default" : "outline"}
        render={<Link href={href} id={`review-${id}`} scroll={!returned} prefetch={false} />}>
        {session.mine ? "Continuer" : "Consulter"}
      </Button>
    ) : (
      <div className="flex items-center gap-2">
        <Link className="text-xs text-muted-foreground hover:underline" href={href} scroll={!returned} prefetch={false}>Consulter</Link>
        <StartReview id={id} href={href} returned={returned} />
      </div>
    )}
  </div>;
}

export function StartReview({ id = null, href, returned = false }: { id?: string | null; href?: string; returned?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  function claim() {
    setError("");
    start(async () => {
      const result = await startReview(id, returned);
      if (!result.ok || !result.body) {
        setError(result.ok ? "Actualisez la liste." : result.message);
        router.refresh();
        return;
      }
      if (!id) {
        const query = returned ? "renvois=1" : new URLSearchParams({ list: "validation=doubt&sort=oldest" }).toString();
        router.push(`/signalements/${result.body.reportId}?${query}`);
      } else if (href) router.push(href, { scroll: !returned });
      router.refresh();
    });
  }
  return <div className="grid gap-1">
    <Button type="button" id={id && href ? `review-${id}` : undefined} size={id ? "sm" : "default"}
      className={id ? "bg-emerald-700 text-white hover:bg-emerald-800" : undefined} disabled={pending} onClick={claim}>
      {pending ? "Ouverture…" : id ? "Traiter" : returned ? "Traiter la prochaine facture" : "Traiter le prochain dossier"}
    </Button>
    {error && <span role="alert" className="max-w-56 text-xs whitespace-normal text-destructive">{error}</span>}
  </div>;
}

function Release({ session }: { session: ReviewSession }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  function release() {
    if (!session.mine && !window.confirm(`Interrompre le traitement de ${session.agent} et libérer ce dossier ?`)) return;
    start(async () => {
      const result = await updateReview(session.id, "release");
      if (!result.ok) setError(result.message);
      router.refresh();
    });
  }
  return <div className="grid gap-1">
    <Button type="button" variant={session.mine ? "outline" : "destructive"} disabled={pending} onClick={release}>
      {session.mine ? "Libérer le dossier" : "Forcer la libération"}
    </Button>
    {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
  </div>;
}

function InactivityWarning({ session }: { session: ReviewSession }) {
  const router = useRouter();
  const extend = useRef<() => void>(() => {});
  const [seconds, setSeconds] = useState(session.remaining);
  const [error, setError] = useState("");
  useEffect(() => {
    let deadline = Date.now() + session.remaining * 1000;
    let lastSent = 0;
    let lastActivity = 0;
    let busy = false;
    let stopped = false;
    async function tick() {
      if (stopped) return;
      const now = Date.now();
      const remaining = Math.max(0, Math.ceil((deadline - now) / 1000));
      setSeconds(remaining);
      if (busy) return;
      if (!remaining) {
        stopped = true;
        router.refresh();
        return;
      }
      // Never extend an unattended tab on a timer or a background refresh.
      if (lastActivity <= lastSent || now - lastSent < 20000 || document.hidden) return;
      busy = true;
      lastSent = now;
      try {
        const result = await updateReview(session.id, "renew");
        if (stopped) return;
        if (result.ok) {
          deadline = now + 300000;
          setSeconds(300);
          setError("");
        } else {
          setError(result.message);
          router.refresh();
        }
      } catch {
        if (!stopped) setError("Connexion interrompue. Vérifiez que le dossier est toujours à vous.");
      } finally {
        busy = false;
      }
    }
    extend.current = () => {
      lastActivity = Date.now();
      void tick();
    };
    function activity(event: Event) {
      if (event.isTrusted && !document.hidden && lastActivity < Date.now() - 1000) extend.current();
    }
    const events = ["pointerdown", "keydown", "wheel", "touchmove"];
    for (const name of events) window.addEventListener(name, activity, { passive: true });
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      for (const name of events) window.removeEventListener(name, activity);
    };
  }, [router, session.id, session.remaining]);
  if (seconds > 60 && !error) return null;
  return <div role="alert" className="fixed inset-x-4 bottom-5 z-50 mx-auto flex w-fit max-w-[90vw] flex-wrap items-center gap-3 rounded-lg border border-warning bg-warning-soft p-4 text-sm font-medium text-warning shadow-lg">
    {error || (seconds ? `Sans activité, ce dossier sera libéré dans ${seconds} s.` : "Traitement expiré. Actualisation en cours…")}
    {seconds > 0 && <Button size="sm" onClick={() => extend.current()}>Continuer le traitement</Button>}
  </div>;
}

function BusyMessage({ session }: { session: ReviewSession }) {
  const [minutes, setMinutes] = useState(Math.floor(session.elapsed / 60));
  useEffect(() => {
    const start = Date.now() - session.elapsed * 1000;
    const timer = window.setInterval(() => setMinutes(Math.floor((Date.now() - start) / 60000)), 5000);
    return () => window.clearInterval(timer);
  }, [session.elapsed]);
  const duration = minutes ? `depuis ${minutes} minute${minutes > 1 ? "s" : ""}` : "depuis moins d’une minute";
  return <>Dossier en cours de traitement par {session.agent} {duration}.</>;
}

export function ReviewBar({ id, session, admin, returned }: {
  id: string; session?: ReviewSession; admin: boolean; returned: boolean;
}) {
  const tone = !session ? "bg-success-soft text-success" : session.mine ? "bg-accent text-primary" : "bg-warning-soft text-warning";
  return <div className={`flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3 text-sm ${tone}`}>
    <div role="status">
      <p className="font-semibold">{!session ? "Dossier disponible" : session.mine ? "Vous traitez ce dossier" : <BusyMessage key={session.id} session={session} />}</p>
      <p>{!session ? "Cliquez sur Traiter pour commencer la vérification." : session.mine
        ? "Après 5 minutes d’inactivité, le dossier redevient disponible."
        : "Vous pouvez consulter les pièces ou passer au dossier suivant."}</p>
    </div>
    {!session ? <StartReview id={id} returned={returned} /> : <div className="flex flex-wrap gap-2">
      {session.mine && <InactivityWarning key={session.id} session={session} />}
      {(session.mine || admin) && <Release session={session} />}
      {!session.mine && <StartReview returned={returned} />}
    </div>}
  </div>;
}
