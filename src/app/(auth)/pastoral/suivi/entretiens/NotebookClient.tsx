"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";
import { Alert, Button, Checkbox, EmptyState, Input, Modal, Select } from "@/components/ui";
import { paths } from "@/lib/paths";
import ExportPanel from "./ExportPanel";

interface ContactRow {
  id: string;
  name: string;
  noteCount: number;
  lastHeldOn: string | null;
  source: "APPOINTMENT" | "FOLLOWUP" | null;
}

interface Source {
  kind: "APPOINTMENT" | "FOLLOWUP";
  id: string;
  name: string;
  date: string;
}

const SOURCE_LABELS = { APPOINTMENT: "Rendez-vous", FOLLOWUP: "Suivi de nouveau converti" } as const;

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("fr-FR", { timeZone: "UTC" });

function AddContactModal({ churchId, open, onClose }: Readonly<{ churchId: string; open: boolean; onClose: () => void }>) {
  const uid = useId();
  const router = useRouter();
  const [sources, setSources] = useState<Source[] | null>(null);
  const [source, setSource] = useState("");
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || sources) return;
    fetch(`/api/care/notebook/sources?churchId=${encodeURIComponent(churchId)}`)
      .then((r) => (r.ok ? r.json() : []))
      .then(setSources)
      .catch(() => setSources([]));
  }, [open, sources, churchId]);

  async function submit() {
    setSaving(true);
    setError(null);
    const [kind, id] = source ? source.split(":") : [];
    try {
      const res = await fetch("/api/care/notebook/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          churchId,
          name: name.trim() || undefined,
          source: kind ? { kind, id } : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Erreur lors de l'enregistrement");
        return;
      }
      router.push(paths.care.notebookContact(data.id));
    } catch {
      setError("Erreur réseau");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Ajouter une personne">
      <div className="flex flex-col gap-4">
        {sources && sources.length > 0 && (
          <Select
            id={`${uid}-source`}
            label="Depuis un accompagnement qui vous est confié (facultatif)"
            placeholder="Aucun"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            options={sources.map((s) => ({
              value: `${s.kind}:${s.id}`,
              label: `${s.name} — ${SOURCE_LABELS[s.kind]} du ${day(s.date)}`,
            }))}
          />
        )}
        <Input
          id={`${uid}-name`}
          label={source ? "Nom (facultatif, repris de l'accompagnement)" : "Nom de la personne"}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={200}
        />
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button onClick={submit} disabled={saving || (!name.trim() && !source)}>
            {saving ? "Ajout en cours…" : "Ajouter"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export default function NotebookClient({
  churchId,
  canCreate,
  contacts,
}: Readonly<{ churchId: string; canCreate: boolean; contacts: ContactRow[] }>) {
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const allSelected = contacts.length > 0 && selected.length === contacts.length;

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div className="flex flex-col gap-6">
      {canCreate && (
        <div>
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" className="size-4" strokeWidth={1.75} />
            Ajouter une personne
          </Button>
        </div>
      )}

      {contacts.length === 0 ? (
        <div className="rounded-card border border-line bg-surface">
          <EmptyState
            title="Aucune personne dans votre carnet"
            description={canCreate ? "Ajoutez une personne pour noter vos entretiens avec elle." : undefined}
          />
        </div>
      ) : (
        <section>
          <label className="mb-2 flex min-h-11 items-center gap-3 text-sm text-ink-muted">
            <Checkbox
              checked={allSelected}
              indeterminate={selected.length > 0 && !allSelected}
              onChange={() => setSelected(allSelected ? [] : contacts.map((c) => c.id))}
            />
            Tout sélectionner pour un export groupé
          </label>
          <ul className="flex flex-col gap-2">
            {contacts.map((c) => (
              <li key={c.id} className="flex items-center gap-3 rounded-card border border-line bg-surface px-4 py-2 shadow-card">
                <Checkbox
                  aria-label={`Sélectionner ${c.name}`}
                  checked={selected.includes(c.id)}
                  onChange={() => toggle(c.id)}
                />
                <Link
                  href={paths.care.notebookContact(c.id)}
                  className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{c.name}</span>
                    <span className="block text-xs text-ink-muted">
                      {c.noteCount === 0 ? "Aucune note" : `${c.noteCount} note${c.noteCount > 1 ? "s" : ""}`}
                      {c.lastHeldOn && ` · dernier entretien le ${day(c.lastHeldOn)}`}
                      {c.source && ` · ${SOURCE_LABELS[c.source]}`}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-subtle" strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {selected.length > 0 && (
        <section className="rounded-card border border-line bg-surface p-4 shadow-card md:p-5">
          <h2 className="mb-3 text-sm font-semibold text-ink">
            Exporter {selected.length > 1 ? `${selected.length} personnes` : "1 personne"}
          </h2>
          <ExportPanel churchId={churchId} contactIds={selected} />
        </section>
      )}

      {canCreate && <AddContactModal churchId={churchId} open={adding} onClose={() => setAdding(false)} />}
    </div>
  );
}
