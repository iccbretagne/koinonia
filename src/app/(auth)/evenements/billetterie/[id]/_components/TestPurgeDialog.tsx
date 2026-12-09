"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Input, Modal, SkeletonList, useToast } from "@/components/ui";
import type { TestPurgePreview } from "@/modules/ticketing";

const euros = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

/**
 * Purge des réservations de test (spec 099) : l'aperçu se charge à l'ouverture, la purge exige de
 * recopier le nom court de l'événement et l'empreinte de l'aperçu (données changées ⇒ refus).
 */
/** Monté à l'ouverture seulement (état neuf à chaque fois). */
export default function TestPurgeDialog({ eventId, onClose }: { readonly eventId: string; readonly onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const id = useId();
  const [preview, setPreview] = useState<TestPurgePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/ticketing/events/${eventId}/test-purge`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok) setPreview(data as TestPurgePreview);
        else setError(data.error ?? "L'aperçu n'a pas pu être chargé.");
      })
      .catch(() => !cancelled && setError("Erreur réseau : réessayez."));
    return () => {
      cancelled = true;
    };
  }, [eventId, reload]);

  function refresh() {
    setPreview(null);
    setError(null);
    setTyped("");
    setReload((n) => n + 1);
  }

  const matches = !!preview && typed.trim().toLowerCase() === preview.confirmText.toLowerCase();

  async function purge() {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/ticketing/events/${eventId}/test-purge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fingerprint: preview.fingerprint, confirmText: typed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "La purge n'a pas abouti : rien n'a été supprimé.");
        return;
      }
      toast.success("Réservations de test purgées : l'événement repart de zéro.");
      onClose();
      router.refresh();
    } catch {
      setError("Erreur réseau : rien n'a été supprimé.");
    } finally {
      setBusy(false);
    }
  }

  const c = preview?.counts;
  return (
    <Modal open onClose={onClose} title="Purger les réservations de test ?" size="lg">
      <div className="flex flex-col gap-4">
        {!preview && !error && <SkeletonList rows={4} />}

        {error && (
          <Alert tone="danger" role="alert" action={<Button type="button" variant="secondary" size="sm" onClick={refresh}>Refaire l&apos;aperçu</Button>}>
            {error}
          </Alert>
        )}

        {preview && !preview.purgeable && <Alert tone="info">{preview.reason}</Alert>}

        {preview?.purgeable && c && (
          <>
            <Alert tone="warning" title="Action irréversible, sur toutes les réservations de l'événement.">
              À utiliser avant d&apos;annoncer l&apos;ouverture : une vraie réservation serait supprimée aussi. Les personnes inscrites ne
              sont pas prévenues et leurs liens ne mèneront plus à rien.
            </Alert>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-ink-muted">Supprimé</h3>
                <ul className="space-y-0.5 text-[15px] leading-[22px] text-ink">
                  <li>{plural(c.bookings, "réservation")}, {plural(c.participants, "participant")}</li>
                  <li>{plural(c.items, "option réservée", "options réservées")}, dont {c.deliveredItems} remise{c.deliveredItems > 1 ? "s" : ""}</li>
                  <li>{plural(c.payments, "paiement")} (confirmés : {euros(c.confirmedAmount)})</li>
                  <li>{plural(c.passages, "passage")} au contrôle, dont {c.staffPassages} de l&apos;équipe</li>
                  <li>{plural(c.onsiteSales, "vente")} sur place ({euros(c.onsiteAmount)})</li>
                </ul>
              </div>
              <div>
                <h3 className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-ink-muted">Remis à zéro</h3>
                <ul className="space-y-0.5 text-[15px] leading-[22px] text-ink">
                  <li>Places disponibles et stocks des options</li>
                  <li>Jauge, présences et alertes de jauge</li>
                  <li>Numérotation : prochaine réservation n° 1</li>
                </ul>
                <h3 className="mb-1 mt-3 text-[13px] font-semibold uppercase tracking-wide text-ink-muted">Conservé</h3>
                <p className="text-[15px] leading-[22px] text-ink">
                  Paramètres, tarifs, options et menus, équipe et postes, site et images, visuel du billet, formulaires liés.
                </p>
              </div>
            </div>

            {preview.bookings.length > 0 && (
              <details className="rounded-card border border-line">
                <summary className="min-h-11 cursor-pointer px-4 py-3 text-[15px] font-semibold text-ink">
                  Voir les {plural(preview.bookings.length, "réservation")}
                </summary>
                <ul className="max-h-60 divide-y divide-line overflow-y-auto border-t border-line">
                  {preview.bookings.map((b) => (
                    <li key={b.reference} className="flex justify-between gap-3 px-4 py-2 text-[13px] leading-[18px]">
                      <span className="font-semibold tabular-nums text-ink">{b.reference}</span>
                      <span className="flex-1 truncate text-ink">{b.contactName}</span>
                      <span className="text-ink-muted">{plural(b.participants, "participant")}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}

            <Input
              id={`${id}-confirm`}
              label={`Recopiez « ${preview.confirmText} » pour confirmer`}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>Garder les réservations</Button>
          {preview?.purgeable && (
            <Button type="button" variant="danger" onClick={purge} disabled={!matches || busy}>
              {busy ? "Purge en cours…" : "Purger les réservations"}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
