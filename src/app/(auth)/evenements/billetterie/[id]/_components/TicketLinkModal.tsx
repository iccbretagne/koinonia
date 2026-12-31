"use client";

import { useEffect, useState } from "react";
import { Copy, ExternalLink, Share2 } from "lucide-react";
import { Alert, Button, Input, Modal, buttonClasses, useToast } from "@/components/ui";

type Target = { readonly bookingId: string; readonly participantId: string; readonly name: string };

/**
 * Billet d'un participant, à la demande de l'organisation (contact qui n'a pas reçu l'email) :
 * le lien est relu par la vue de la réservation (`payments`), jamais stocké dans la liste des
 * inscrits. Depuis la page du billet, on l'affiche, l'imprime ou le télécharge (PNG/PDF).
 */
export default function TicketLinkModal({ eventId, target, onClose }: { readonly eventId: string; readonly target: Target; readonly onClose: () => void }) {
  const toast = useToast();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const res = await fetch(`/api/ticketing/events/${eventId}/bookings/${target.bookingId}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? "Billet indisponible.");
        const participant = (data.participants as { id: string; ticketUrl: string | null }[] | undefined)?.find((p) => p.id === target.participantId);
        if (!participant?.ticketUrl) throw new Error("Ce billet n'est plus valable.");
        if (alive) setUrl(participant.ticketUrl);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Billet indisponible.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [eventId, target.bookingId, target.participantId]);

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Lien du billet copié");
    } catch {
      toast.error("Copie impossible : sélectionnez le lien.");
    }
  }

  async function share() {
    if (!url) return;
    try {
      await navigator.share({ title: `Billet de ${target.name}`, url });
    } catch {
      // Partage annulé par la personne : rien à signaler.
    }
  }

  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <Modal open onClose={onClose} title={`Billet de ${target.name}`} mobileLayout="sheet">
      <div className="space-y-4">
        {error ? (
          <Alert tone="danger" title={error} />
        ) : (
          <>
            <p className="text-[15px] text-ink-muted">
              Ouvrez le billet pour l&apos;afficher, l&apos;imprimer ou le télécharger, ou transmettez ce lien à la personne. Il ne
              donne accès qu&apos;à ce billet.
            </p>
            <Input readOnly value={url ?? "Chargement…"} aria-label="Lien du billet" onFocus={(e) => e.currentTarget.select()} />
            <div className="flex flex-wrap gap-2">
              {url ? (
                <a href={url} target="_blank" rel="noopener noreferrer" className={buttonClasses("primary")}>
                  <ExternalLink className="size-4" aria-hidden="true" strokeWidth={1.75} /> Ouvrir le billet
                </a>
              ) : (
                <Button type="button" disabled>
                  Ouvrir le billet
                </Button>
              )}
              <Button type="button" variant="secondary" disabled={!url} onClick={copy}>
                <Copy className="size-4" aria-hidden="true" strokeWidth={1.75} /> Copier le lien
              </Button>
              {canShare && (
                <Button type="button" variant="secondary" disabled={!url} onClick={share}>
                  <Share2 className="size-4" aria-hidden="true" strokeWidth={1.75} /> Partager
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
