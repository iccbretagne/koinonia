"use client";

import { useEffect, useMemo, useState } from "react";
import { LogIn, RefreshCw } from "lucide-react";
import QrSvg from "@/components/ticketing/QrSvg";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { qrPath } from "@/lib/qr";

type State = { kind: "loading" } | { kind: "ready"; url: string; expiresAt: number } | { kind: "expired" } | { kind: "opening" } | { kind: "error"; message: string };

/**
 * « Changer de vendeur » (spec 097, lot 8f, ADR-0037) : l'ordinateur affiche un QR ; le vendeur
 * le lit avec l'appareil photo de son téléphone, déjà connecté à Koinonia, et confirme. La caisse
 * s'ouvre alors sous son compte, sans repasser par Google. À défaut (pas de téléphone), se
 * reconnecter avec Google reste possible.
 */
export default function QuickLoginModal({ onClose, switchSeller }: { readonly onClose: () => void; readonly switchSeller: () => Promise<void> }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [now, setNow] = useState(() => Date.now());

  // Chaque « Nouveau code » relance la demande (clé incrémentée).
  const [round, setRound] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/bookshop/quick-login", { method: "POST" });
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
  }, [round]);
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
        const res = await fetch("/api/bookshop/quick-login", { cache: "no-store" });
        const { status } = (await res.json()) as { status?: string };
        if (!alive) return;
        if (status === "expired") setState({ kind: "expired" });
        if (status === "approved") {
          alive = false;
          setState({ kind: "opening" });
          const done = await fetch("/api/bookshop/quick-login/complete", { method: "POST" });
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
  }, [state.kind]);

  const qr = useMemo(() => (state.kind === "ready" ? qrPath(state.url) : null), [state]);
  const seconds = state.kind === "ready" ? Math.max(0, Math.round((state.expiresAt - now) / 1000)) : 0;

  return (
    <Modal open onClose={onClose} title="Changer de vendeur">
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
        <form action={switchSeller} className="w-full border-t border-line pt-3">
          <Button type="submit" variant="ghost" size="sm">
            <LogIn aria-hidden="true" className="size-4" /> Pas de téléphone ? Se reconnecter avec Google
          </Button>
        </form>
      </div>
    </Modal>
  );
}
