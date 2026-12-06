"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import QrSvg from "@/components/ticketing/QrSvg";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import { qrPath } from "@/lib/qr";

type State = { kind: "loading" } | { kind: "ready"; url: string; expiresAt: number } | { kind: "expired" } | { kind: "opening" } | { kind: "error"; message: string };

/**
 * Code de connexion rapide à la caisse (spec 097, lot 8f, ADR-0037) : l'ordinateur affiche un QR ;
 * le vendeur le lit avec l'appareil photo de son téléphone, déjà connecté à Koinonia, et confirme.
 * La caisse s'ouvre alors sous son compte, sans repasser par Google. Partagé par « Changer de
 * vendeur » (`endpoint` = `/api/bookshop/quick-login`, ordinateur connecté) et le lien de
 * démarrage `/caisse` (`/api/bookshop/public/till-login`, poste enregistré, personne connecté).
 */
export default function QuickLoginPanel({ endpoint, footer }: { readonly endpoint: string; readonly footer?: ReactNode }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [now, setNow] = useState(() => Date.now());

  // Chaque « Nouveau code » relance la demande (clé incrémentée).
  const [round, setRound] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(endpoint, { method: "POST" });
        const body = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok) setState({ kind: "error", message: body.error ?? "Code indisponible. Réessayez dans un instant." });
        else setState({ kind: "ready", url: `${window.location.origin}${body.path}`, expiresAt: Date.parse(body.expiresAt) });
      } catch {
        if (alive) setState({ kind: "error", message: "Connexion impossible. Réessayez dans un instant." });
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [round, endpoint]);
  const restart = () => {
    setState({ kind: "loading" });
    setRound((r) => r + 1);
  };

  // Attente de la confirmation du téléphone : état interrogé toutes les 2 s.
  useEffect(() => {
    if (state.kind !== "ready") return;
    let alive = true;
    const timer = setInterval(async () => {
      setNow(Date.now());
      try {
        const res = await fetch(endpoint, { cache: "no-store" });
        const { status } = (await res.json()) as { status?: string };
        if (!alive) return;
        if (status === "expired") setState({ kind: "expired" });
        if (status === "approved") {
          alive = false;
          setState({ kind: "opening" });
          const done = await fetch(`${endpoint}/complete`, { method: "POST" });
          const body = await done.json().catch(() => ({}));
          // Rechargement complet : toute la page reprend la nouvelle session.
          if (done.ok) window.location.assign(body.redirect);
          else setState({ kind: "error", message: body.error ?? "Connexion impossible. Affichez un nouveau code." });
        }
      } catch {
        // réseau instable : nouvel essai au prochain tour
      }
    }, 2000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [state.kind, endpoint]);

  const qr = useMemo(() => (state.kind === "ready" ? qrPath(state.url) : null), [state]);
  const seconds = state.kind === "ready" ? Math.max(0, Math.round((state.expiresAt - now) / 1000)) : 0;

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      {state.kind === "ready" && qr && (
        <>
          <p className="text-ink">Avec l&apos;appareil photo de votre téléphone, connecté à Koinonia, lisez ce code puis confirmez.</p>
          <QrSvg qr={qr} label="Code de connexion à la caisse" className="size-56" />
          <p className="text-sm text-ink-muted" aria-live="polite">
            {seconds > 0 ? `Valable encore ${seconds} s.` : "Vérification…"}
          </p>
        </>
      )}
      {state.kind === "loading" && <p className="text-ink-muted">Préparation du code…</p>}
      {state.kind === "opening" && <p className="text-ink">Confirmé : ouverture de la caisse à votre nom…</p>}
      {state.kind === "expired" && <Alert tone="info">Ce code a expiré.</Alert>}
      {state.kind === "error" && <Alert tone="warning">{state.message}</Alert>}
      {(state.kind === "expired" || state.kind === "error") && (
        <Button variant="primary" onClick={restart}>
          <RefreshCw aria-hidden="true" className="size-4" /> Nouveau code
        </Button>
      )}
      {footer}
    </div>
  );
}
