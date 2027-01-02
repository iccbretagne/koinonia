"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { Alert, Button, EmptyState, FilterChip, Input, Modal, PageHeader, SearchInput, Textarea, buttonClasses } from "@/components/ui";
import { paths } from "@/lib/paths";
import JourneyProgressCard, { JourneyBadges, JourneyBar } from "@/components/integration/JourneyProgress";
import { milestoneState, type JourneyMilestoneDef, type JourneyProgressRow } from "@/modules/integration/schemas";
import { isValidPhone, PHONE_INVALID_MESSAGE } from "@/lib/phone";
import PhoneInput from "@/components/ui/PhoneInput";

export type SourceRequest = {
  id: string;
  status: string;
  assignedFamilyName: string | null;
};

export type Journey = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  sourceRequest: SourceRequest | null;
  createdAt: string;
  progress: JourneyProgressRow[];
  /** Jalons que l'appelant peut cocher sur ce dossier. */
  editable: string[];
};

type Props = {
  readonly churchId: string;
  readonly milestones: readonly JourneyMilestoneDef[];
  readonly initialJourneys: Journey[];
  /** Jalons cochables sur un dossier créé à l'écran (sans référent). */
  readonly defaultEditable: string[];
  readonly canCreate?: boolean;
  /** Coordonnées transmises (accès complet) : sinon ni affichées ni cherchables. */
  readonly showContacts?: boolean;
};

export default function SuiviView({ churchId, milestones, initialJourneys, defaultEditable, canCreate = false, showContacts = false }: Props) {
  const [journeys, setJourneys] = useState<Journey[]>(initialJourneys);
  // "ALL" ou l'id d'un jalon : dossiers qui ne l'ont pas encore atteint.
  const [filter, setFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Journey | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);

  // Formulaire de création
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    email: "",
    notes: "",
  });
  const [createError, setCreateError] = useState<string | null>(null);

  const missing = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const m of milestones) {
      map.set(m.id, new Set(journeys.filter((j) => milestoneState(m, j.progress).status !== "done").map((j) => j.id)));
    }
    return map;
  }, [milestones, journeys]);

  const filtered = journeys.filter((j) => {
    const matchFilter = filter === "ALL" || missing.get(filter)?.has(j.id);
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      j.firstName.toLowerCase().includes(q) ||
      j.lastName.toLowerCase().includes(q) ||
      (j.phone ?? "").includes(q) ||
      (j.email ?? "").toLowerCase().includes(q);
    return matchFilter && matchSearch;
  });

  const handleCreate = async () => {
    setCreateError(null);
    if (!form.firstName || !form.lastName) {
      setCreateError("Prénom et nom obligatoires");
      return;
    }
    if (form.phone.trim() && !isValidPhone(form.phone)) {
      setCreateError(PHONE_INVALID_MESSAGE);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/integration/parcours", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, churchId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Erreur");
      setJourneys((prev) => [{ ...json, progress: [], editable: defaultEditable }, ...prev]);
      setShowCreate(false);
      setForm({ firstName: "", lastName: "", phone: "", email: "", notes: "" });
    } catch (e: unknown) {
      setCreateError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSaving(false);
    }
  };

  const updateProgress = (id: string, progress: JourneyProgressRow[]) => {
    setJourneys((prev) => prev.map((j) => (j.id === id ? { ...j, progress } : j)));
    setSelected((cur) => (cur?.id === id ? { ...cur, progress } : cur));
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <PageHeader
        title="Suivi des arrivants"
        description="Où en est chaque personne : jalons et étapes paramétrés dans les réglages de l'intégration."
        actions={
          canCreate && (
            <Button onClick={() => setShowCreate(true)}>
              <Plus aria-hidden="true" className="size-4" strokeWidth={1.75} />
              Créer un dossier
            </Button>
          )
        }
      />

      {/* Filtres par jalon manquant */}
      <div role="group" aria-label="Filtrer par jalon manquant" className="flex flex-wrap gap-2">
        <FilterChip pressed={filter === "ALL"} onClick={() => setFilter("ALL")}>
          Tous
          <span className="font-normal tabular-nums">{journeys.length}</span>
        </FilterChip>
        {milestones.map((m) => (
          <FilterChip key={m.id} pressed={filter === m.id} onClick={() => setFilter(m.id)}>
            Sans {m.label}
            <span className="font-normal tabular-nums">{missing.get(m.id)?.size ?? 0}</span>
          </FilterChip>
        ))}
      </div>

      {/* Recherche */}
      <SearchInput
        aria-label="Rechercher un dossier"
        placeholder={showContacts ? "Rechercher par nom, téléphone ou email…" : "Rechercher par nom…"}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full sm:w-96"
      />

      {/* Liste */}
      {filtered.length === 0 ? (
        <div className="rounded-card border border-line bg-surface">
          <EmptyState size="sm" title="Aucun dossier trouvé" />
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {filtered.map((j) => (
            <li key={j.id}>
              <button
                type="button"
                onClick={() => setSelected(j)}
                className="w-full rounded-card border border-line bg-surface px-4 py-3 text-left shadow-card transition-colors hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">
                      {j.firstName} {j.lastName}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {[showContacts ? (j.phone ?? j.email ?? "Aucun contact") : null, j.sourceRequest?.assignedFamilyName]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <JourneyBadges milestones={milestones} progress={j.progress} />
                  </div>
                </div>
                <div className="mt-2">
                  <JourneyBar milestones={milestones} progress={j.progress} />
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Modale détail */}
      {selected && (
        <Modal open onClose={() => setSelected(null)} title={`${selected.firstName} ${selected.lastName}`}>
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-1">
              {(selected.phone || selected.email) && (
                <p className="text-sm text-ink-muted">
                  {[selected.phone, selected.email].filter(Boolean).join(" · ")}
                </p>
              )}
              {selected.sourceRequest && (
                <Link
                  href={paths.integration.request(selected.sourceRequest.id)}
                  className={`${buttonClasses("ghost", "sm")} -ml-3 self-start`}
                >
                  Voir la demande d&apos;intégration
                  <ChevronRight aria-hidden="true" className="size-4" strokeWidth={1.75} />
                </Link>
              )}
            </div>

            <section aria-labelledby="suivi-jalons">
              <h3 id="suivi-jalons" className="mb-2 text-sm font-semibold text-ink">
                Jalons
              </h3>
              <JourneyProgressCard
                key={selected.id}
                journeyId={selected.id}
                milestones={milestones}
                initial={selected.progress}
                editable={selected.editable}
                onChange={(p) => updateProgress(selected.id, p)}
              />
            </section>

            {selected.notes && (
              <div>
                <h3 className="mb-1 text-sm font-semibold text-ink">Notes</h3>
                <p className="whitespace-pre-wrap text-sm text-ink-muted">{selected.notes}</p>
              </div>
            )}

            <p className="text-xs text-ink-muted">
              Dossier créé le {new Date(selected.createdAt).toLocaleDateString("fr-FR")}
            </p>
          </div>
        </Modal>
      )}

      {/* Modale création */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Nouveau dossier de suivi">
        <div className="flex flex-col gap-4">
          {createError && <Alert tone="danger">{createError}</Alert>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Prénom"
              required
              value={form.firstName}
              onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))}
            />
            <Input
              label="Nom"
              required
              value={form.lastName}
              onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))}
            />
          </div>
          <PhoneInput
            label="Téléphone"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
          />
          <Input
            label="Email"
            type="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          />
          <Textarea
            label="Notes (facultatif)"
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            rows={3}
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
            <Button variant="secondary" onClick={() => setShowCreate(false)} disabled={saving}>
              Annuler
            </Button>
            <Button onClick={handleCreate} disabled={saving}>
              {saving ? "Création en cours…" : "Créer le dossier"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
