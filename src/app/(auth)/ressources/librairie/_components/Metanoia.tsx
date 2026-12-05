"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import Textarea from "@/components/ui/Textarea";
import { euro, useBookshopApi } from "./useBookshopApi";

export interface MetanoiaRef {
  externalRef: string | null;
  externalUrl: string | null;
  note?: string | null;
}

const fmtDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** Lien vers la pièce Metanoia (journée de vente ou lot de réception), ou un tiret. */
export function MetanoiaLink({ value }: { readonly value: MetanoiaRef | null }) {
  if (!value || (!value.externalRef && !value.externalUrl)) return <span className="text-ink-muted">—</span>;
  if (!value.externalUrl) return <>{value.externalRef}</>;
  return (
    <a href={value.externalUrl} target="_blank" rel="noopener noreferrer" className="text-brand-text underline">
      {value.externalRef ?? "Ouvrir"}
    </a>
  );
}

/** Lien Metanoia d'une journée de vente (`treasury`), partagé par la trésorerie et l'écran Ventes. */
export function DailySyncModal({ date, revenue, sync, onClose }: { readonly date: string; readonly revenue: number | null; readonly sync: MetanoiaRef | null; readonly onClose: () => void }) {
  const { call, busy } = useBookshopApi();
  const [ref, setRef] = useState(sync?.externalRef ?? "");
  const [url, setUrl] = useState(sync?.externalUrl ?? "");
  const [note, setNote] = useState(sync?.note ?? "");
  return (
    <Modal open onClose={onClose} title={`Metanoia — ${fmtDay(date)}`}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-muted">{revenue === null ? "" : `Recette du jour : ${euro(revenue)}. `}Notez la vente correspondante saisie dans Metanoia ; laissez tout vide pour retirer le lien.</p>
        <Input label="Référence de la vente" value={ref} onChange={(e) => setRef(e.target.value)} />
        <Input label="Adresse (https)" type="url" value={url} onChange={(e) => setUrl(e.target.value)} />
        <Textarea label="Note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={async () => {
              if (await call(`/api/bookshop/daily-sync/${date}`, { method: "PUT", json: { externalRef: ref || null, externalUrl: url || null, note: note || null } }, "Lien enregistré")) onClose();
            }}
          >
            {busy ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
