"use client";

import { useState, useSyncExternalStore } from "react";
import { Monitor } from "lucide-react";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import StatusChip from "@/components/ui/StatusChip";
import type { BookshopTillView } from "@/modules/bookshop";
import { WriteGate } from "../_components/BookshopMode";
import { useBookshopApi } from "../_components/useBookshopApi";

const day = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" });

/**
 * Postes de caisse (spec 097, lot 8f, ADR-0037) : enregistrer l'ordinateur de la caisse une fois
 * pour que son lien de démarrage affiche un code de connexion même quand personne n'y est
 * connecté ; retirer un poste volé ou remplacé.
 */
export default function TillsSection({ tills, startPath }: { readonly tills: BookshopTillView[]; readonly startPath: string }) {
  const { call, busy } = useBookshopApi();
  const [name, setName] = useState("");
  const here = tills.find((t) => t.current);
  // Adresse complète seulement dans le navigateur (le serveur ne connaît pas l'origine affichée).
  const origin = useSyncExternalStore(
    () => () => undefined,
    () => window.location.origin,
    () => ""
  );
  const startUrl = `${origin}${startPath}`;
  return (
    <section className="flex flex-col gap-3" aria-labelledby="bookshop-tills">
      <h2 id="bookshop-tills" className="font-display text-lg font-semibold text-ink">
        Postes de caisse
      </h2>
      <p className="text-sm text-ink-muted">
        Enregistrez une fois l&apos;ordinateur de la caisse. Mettez ensuite <strong className="text-ink">{startUrl}</strong> en favori ou en page
        d&apos;accueil du navigateur : même sans personne connecté, il affiche un code que le vendeur lit avec son téléphone pour ouvrir la caisse à son
        nom. Retirez un poste volé ou remplacé.
      </p>
      {tills.length === 0 ? (
        <EmptyState icon={Monitor} size="sm" title="Aucun poste enregistré" />
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
          {tills.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-2 p-3">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold text-ink">{t.name}</span>
                <span className="text-sm text-ink-muted">
                  Enregistré le {day(t.createdAt)}
                  {t.lastUsedAt ? ` · dernière ouverture le ${day(t.lastUsedAt)}` : ""}
                </span>
              </span>
              {t.current && <StatusChip tone="info">Cet ordinateur</StatusChip>}
              <WriteGate quiet>
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => call(`/api/bookshop/tills/${t.id}`, { method: "DELETE" }, "Poste retiré")}>
                  Retirer
                </Button>
              </WriteGate>
            </li>
          ))}
        </ul>
      )}
      {!here && (
        <WriteGate>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await call("/api/bookshop/tills", { method: "POST", json: { name } }, "Cet ordinateur est enregistré comme poste de caisse")) setName("");
            }}
          >
            <Input label="Nom de ce poste" placeholder="Caisse du hall" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="min-w-56 flex-1" />
            <Button type="submit" variant="primary" disabled={busy || !name.trim()}>
              {busy ? "Enregistrement…" : "Enregistrer cet ordinateur"}
            </Button>
          </form>
        </WriteGate>
      )}
    </section>
  );
}
