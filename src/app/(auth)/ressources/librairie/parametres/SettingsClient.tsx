"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import DataTable from "@/components/ui/DataTable";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import StatusChip from "@/components/ui/StatusChip";
import { ORIGIN_KINDS, ORIGIN_KIND_LABEL } from "@/modules/bookshop/schemas";
import type { BookshopOriginView } from "@/modules/bookshop";
import { useBookshopWritable, WriteGate } from "../_components/BookshopMode";
import { useBookshopApi } from "../_components/useBookshopApi";

interface Site {
  id: string;
  publisher: string;
  url: string;
  engine: string;
  active: boolean;
}

export default function SettingsClient({ origins, sites }: { readonly origins: BookshopOriginView[]; readonly sites: Site[] }) {
  return (
    <div className="flex flex-col gap-8">
      <Origins origins={origins} />
      <Sites sites={sites} />
    </div>
  );
}

function Origins({ origins }: { readonly origins: BookshopOriginView[] }) {
  const { call, busy } = useBookshopApi();
  const writable = useBookshopWritable();
  const [editing, setEditing] = useState<BookshopOriginView | "new" | null>(null);
  const [form, setForm] = useState({ name: "", kind: "OWN", reversePct: "0", priority: "1" });
  const open = (o: BookshopOriginView | "new") => {
    setEditing(o);
    setForm(o === "new" ? { name: "", kind: "OWN", reversePct: "0", priority: String(origins.length + 1) } : { name: o.name, kind: o.kind, reversePct: String(o.reversePct), priority: String(o.priority) });
  };
  async function save() {
    const json = { name: form.name, kind: form.kind, reversePct: Number(form.reversePct.replace(",", ".")), priority: Number(form.priority) };
    const ok = await call(editing === "new" ? "/api/bookshop/origins" : `/api/bookshop/origins/${(editing as BookshopOriginView).id}`, { method: editing === "new" ? "POST" : "PATCH", json }, "Origine enregistrée");
    if (ok) setEditing(null);
  }
  return (
    <section className="flex flex-col gap-3" aria-labelledby="bookshop-origins">
      <div className="flex items-center justify-between gap-3">
        <h2 id="bookshop-origins" className="font-display text-lg font-semibold text-ink">
          Origines du stock
        </h2>
        <WriteGate quiet>
          <Button variant="primary" onClick={() => open("new")}>
            Nouvelle origine
          </Button>
        </WriteGate>
      </div>
      <p className="text-sm text-ink-muted">Fonds propre de la librairie, ou dépôt-vente d&apos;un éditeur ou d&apos;une église. La part due à l&apos;origine est figée à chaque réception ; la priorité décide de l&apos;origine vendue en premier.</p>
      <DataTable
        data={origins}
        columns={[
          { header: "Nom", primary: true, accessor: (o) => o.name },
          { header: "Type", accessor: (o) => ORIGIN_KIND_LABEL[o.kind] },
          { header: "Part due", align: "right", accessor: (o) => `${o.reversePct} %` },
          { header: "Priorité", align: "right", accessor: (o) => o.priority },
          { header: "", accessor: (o) => (o.archived ? <StatusChip tone="neutral">Archivée</StatusChip> : null) },
        ]}
        actions={writable ? (o) => (
          <span className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => open(o)}>
              Modifier
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => call(`/api/bookshop/origins/${o.id}`, { method: "PATCH", json: { archived: !o.archived } }, o.archived ? "Origine réactivée" : "Origine archivée")}>
              {o.archived ? "Réactiver" : "Archiver"}
            </Button>
          </span>
        ) : undefined}
        emptyState={<EmptyState size="sm" title="Aucune origine" description="Déclarez au moins le fonds propre de la librairie avant la première réception." />}
      />
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Nouvelle origine" : "Modifier l'origine"}>
        <div className="flex flex-col gap-4">
          <Input label="Nom" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Select label="Type" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} options={ORIGIN_KINDS.map((k) => ({ value: k, label: ORIGIN_KIND_LABEL[k] }))} />
          <div className="grid gap-4 md:grid-cols-2">
            <Input label="Part due à l'origine (%)" inputMode="decimal" value={form.reversePct} onChange={(e) => setForm({ ...form, reversePct: e.target.value })} hint="Les réceptions déjà faites gardent leur part." />
            <Input label="Priorité" inputMode="numeric" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} hint="1 = vendue en premier." />
          </div>
          <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Annuler
            </Button>
            <Button variant="primary" onClick={save} disabled={busy || !form.name.trim()}>
              {busy ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  );
}

function Sites({ sites }: { readonly sites: Site[] }) {
  const { call, busy } = useBookshopApi();
  const writable = useBookshopWritable();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ publisher: "", url: "https://" });
  async function save() {
    const ok = await call("/api/bookshop/publisher-sites", { method: "POST", json: form }, "Boutique ajoutée");
    if (ok) {
      setOpen(false);
      setForm({ publisher: "", url: "https://" });
    }
  }
  return (
    <section className="flex flex-col gap-3" aria-labelledby="bookshop-sites">
      <div className="flex items-center justify-between gap-3">
        <h2 id="bookshop-sites" className="font-display text-lg font-semibold text-ink">
          Boutiques d&apos;éditeurs
        </h2>
        <WriteGate quiet>
          <Button variant="secondary" onClick={() => setOpen(true)}>
            Ajouter une boutique
          </Button>
        </WriteGate>
      </div>
      <p className="text-sm text-ink-muted">Boutiques en ligne (Shopify) consultées en premier par la recherche par ISBN, pour retrouver fiche, prix et couverture.</p>
      <DataTable
        data={sites}
        columns={[
          { header: "Éditeur", primary: true, accessor: (s) => s.publisher },
          { header: "Adresse", accessor: (s) => s.url },
          { header: "", accessor: (s) => (s.active ? null : <StatusChip tone="neutral">Désactivée</StatusChip>) },
        ]}
        actions={writable ? (s) => (
          <span className="flex gap-2">
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => call(`/api/bookshop/publisher-sites/${s.id}`, { method: "PATCH", json: { active: !s.active } }, s.active ? "Boutique désactivée" : "Boutique activée")}>
              {s.active ? "Désactiver" : "Activer"}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => call(`/api/bookshop/publisher-sites/${s.id}`, { method: "DELETE" }, "Boutique supprimée")}>
              Supprimer
            </Button>
          </span>
        ) : undefined}
        emptyState={<EmptyState size="sm" title="Aucune boutique" />}
      />
      <Modal open={open} onClose={() => setOpen(false)} title="Ajouter une boutique">
        <div className="flex flex-col gap-4">
          <Input label="Éditeur" value={form.publisher} onChange={(e) => setForm({ ...form, publisher: e.target.value })} />
          <Input label="Adresse de la boutique" type="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} hint="En https, par exemple https://boutique.editeur.fr" />
          <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button variant="primary" onClick={save} disabled={busy || !form.publisher.trim() || !form.url.startsWith("https://")}>
              {busy ? "Enregistrement…" : "Ajouter"}
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
