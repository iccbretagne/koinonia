"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import ConfirmModal from "@/components/ui/ConfirmModal";
import DataTable from "@/components/ui/DataTable";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import StatusChip from "@/components/ui/StatusChip";
import type { BookshopSharesView } from "@/modules/bookshop";
import { useBookshopWritable, WriteGate } from "../_components/BookshopMode";
import { useBookshopApi } from "../_components/useBookshopApi";

const date = (iso: string) => new Date(iso).toLocaleDateString("fr-FR");

/** Partages du catalogue et seuil « stock faible » (fournisseur). */
export default function SharesPanel({ shares, settings }: { readonly shares: BookshopSharesView; readonly settings: { storefrontEnabled: boolean; storefrontIntro: string | null; lowStockThreshold: number } }) {
  const { call, busy } = useBookshopApi();
  const writable = useBookshopWritable();
  const [clientChurchId, setClientChurchId] = useState("");
  const [threshold, setThreshold] = useState(String(settings.lowStockThreshold));
  const [revoking, setRevoking] = useState<{ id: string; name: string } | null>(null);
  const active = new Set(shares.shares.filter((s) => !s.revokedAt).map((s) => s.client.id));
  const t = Number(threshold);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3" aria-labelledby="shares-title">
        <h2 id="shares-title" className="font-display text-lg font-semibold text-ink">
          Églises invitées
        </h2>
        <p className="text-sm text-ink-muted">Une église invitée voit votre catalogue actif avec une disponibilité indicative, et peut vous commander. Elle ne voit jamais le stock exact, les origines, les ventes ni la trésorerie.</p>
        <DataTable
          data={shares.shares}
          emptyMessage="Le catalogue n'est partagé avec aucune église."
          columns={[
            { header: "Église", primary: true, accessor: (s) => s.client.name },
            { header: "État", accessor: (s) => (s.revokedAt ? <StatusChip tone="neutral">Retiré le {date(s.revokedAt)}</StatusChip> : <StatusChip tone="success">Partagé depuis le {date(s.createdAt)}</StatusChip>) },
            { header: "Par", accessor: (s) => s.createdBy ?? "—", hideOnMobile: true },
          ]}
          actions={(s) =>
            s.revokedAt || !writable ? null : (
              <Button variant="ghost" size="sm" onClick={() => setRevoking({ id: s.id, name: s.client.name })}>
                Retirer
              </Button>
            )
          }
        />
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await call("/api/bookshop/shares", { method: "POST", json: { clientChurchId } }, "Catalogue partagé")) setClientChurchId("");
          }}
        >
          <Select
            label="Partager avec"
            placeholder="Choisir une église"
            value={clientChurchId}
            onChange={(e) => setClientChurchId(e.target.value)}
            options={shares.churches.filter((c) => !active.has(c.id)).map((c) => ({ value: c.id, label: c.name }))}
          />
          <WriteGate>
            <Button type="submit" variant="primary" disabled={busy || !clientChurchId}>
              Partager
            </Button>
          </WriteGate>
        </form>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="threshold-title">
        <h2 id="threshold-title" className="font-display text-lg font-semibold text-ink">
          Seuil « stock faible »
        </h2>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            await call("/api/bookshop/settings", { method: "PUT", json: { storefrontEnabled: settings.storefrontEnabled, storefrontIntro: settings.storefrontIntro, lowStockThreshold: t } }, "Seuil enregistré");
          }}
        >
          <Input label="Exemplaires ou moins" type="number" inputMode="numeric" min={0} value={threshold} onChange={(e) => setThreshold(e.target.value)} hint="Au-delà : « disponible » ; à zéro : « sur commande »." />
          <WriteGate>
            <Button type="submit" variant="secondary" disabled={busy || !(Number.isInteger(t) && t >= 0)}>
              Enregistrer
            </Button>
          </WriteGate>
        </form>
      </section>

      <ConfirmModal
        open={!!revoking}
        onCancel={() => setRevoking(null)}
        confirming={busy}
        title="Retirer le partage ?"
        message={`${revoking?.name ?? ""} ne pourra plus voir votre catalogue ni envoyer de nouvelle commande. Les commandes déjà envoyées restent à traiter.`}
        confirmLabel="Retirer"
        onConfirm={async () => {
          if (revoking) await call(`/api/bookshop/shares/${revoking.id}`, { method: "DELETE" }, "Partage retiré");
          setRevoking(null);
        }}
      />
    </div>
  );
}
