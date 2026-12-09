"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  Alert,
  Button,
  CheckboxGroup,
  IconButton,
  Input,
  Modal,
  Select,
  StatusChip,
  Switch,
  Textarea,
  useToast,
} from "@/components/ui";
import { JOURNEY_EDITORS, JOURNEY_EDITOR_LABELS, type JourneyEditor } from "@/modules/integration/schemas";

export interface MilestoneConfig {
  id?: string;
  label: string;
  description: string | null;
  editors: JourneyEditor[];
  minSteps: number | null;
  archived: boolean;
  used: number;
  steps: { id?: string; label: string; description: string | null; archived: boolean; used: number }[];
}

function move<T>(list: readonly T[], from: number, to: number): T[] {
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

function ruleLabel(m: MilestoneConfig): string {
  const active = m.steps.filter((s) => !s.archived).length;
  if (active === 0) return "Jalon simple : atteint ou non";
  if (m.minSteps === null || m.minSteps >= active) return `${active} étapes, atteint quand toutes sont faites`;
  return `${active} étapes, atteint à partir de ${m.minSteps}`;
}

function editorsLabel(m: MilestoneConfig): string {
  const teams = m.editors.map((e) => JOURNEY_EDITOR_LABELS[e].toLowerCase());
  return ["Administration et secrétariat", ...teams].join(", ");
}

const EMPTY: MilestoneConfig = { label: "", description: null, editors: ["INTEGRATION"], minSteps: null, archived: false, used: 0, steps: [] };

/**
 * Jalons du suivi des arrivants (spec 102) : liste ordonnée, éditée jalon par jalon. Chaque
 * changement enregistre tout le paramétrage ; un jalon ou une étape déjà cochés s'archivent.
 */
export default function MilestonesSettings({ churchId, initial }: { readonly churchId: string; readonly initial: MilestoneConfig[] }) {
  const [milestones, setMilestones] = useState<MilestoneConfig[]>(initial);
  const [editing, setEditing] = useState<{ index: number | null; draft: MilestoneConfig } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function save(next: MilestoneConfig[]): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/integration/journey-milestones", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          churchId,
          milestones: next.map((m) => ({
            id: m.id,
            label: m.label,
            description: m.description,
            editors: m.editors,
            minSteps: m.minSteps,
            archived: m.archived,
            steps: m.steps.map((s) => ({ id: s.id, label: s.label, description: s.description, archived: s.archived })),
          })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Enregistrement impossible");
      setMilestones(json as MilestoneConfig[]);
      toast.success("Jalons enregistrés");
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function submitDraft() {
    if (!editing) return;
    const { index, draft } = editing;
    const cleaned = { ...draft, steps: draft.steps.filter((s) => s.label.trim() !== "" || s.id) };
    const next = index === null ? [...milestones, cleaned] : milestones.map((m, i) => (i === index ? cleaned : m));
    if (await save(next)) setEditing(null);
  }

  async function removeDraft() {
    if (!editing || editing.index === null) return;
    const next = milestones.filter((_, i) => i !== editing.index);
    if (await save(next)) setEditing(null);
  }

  const draft = editing?.draft;
  const setDraft = (patch: Partial<MilestoneConfig>) => setEditing((e) => (e ? { ...e, draft: { ...e.draft, ...patch } } : e));
  const setStep = (i: number, patch: Partial<MilestoneConfig["steps"][number]>) =>
    setDraft({ steps: draft!.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const activeSteps = draft ? draft.steps.filter((s) => !s.archived).length : 0;

  return (
    <section aria-labelledby="jalons-titre" className="flex flex-col gap-3">
      <div>
        <h2 id="jalons-titre" className="font-display text-[17px] font-semibold text-ink">
          Suivi des arrivants
        </h2>
        <p className="text-sm text-ink-muted">
          Jalons cochés sur chaque dossier de suivi, dans cet ordre. Un jalon peut avoir des étapes (ex. Formation : PCNC 001,
          101, 201, RTT) : il apparaît « en cours » tant qu&apos;il n&apos;est pas atteint.
        </p>
      </div>

      {error && !editing && <Alert tone="danger">{error}</Alert>}

      <ul className="flex flex-col gap-2">
        {milestones.map((m, i) => (
          <li key={m.id ?? i} className="flex items-center gap-2 rounded-card border border-line bg-surface p-3">
            <div className="flex flex-col">
              <IconButton
                size="sm"
                icon={ArrowUp}
                aria-label={`Monter « ${m.label} »`}
                disabled={i === 0 || saving}
                onClick={() => save(move(milestones, i, i - 1))}
              />
              <IconButton
                size="sm"
                icon={ArrowDown}
                aria-label={`Descendre « ${m.label} »`}
                disabled={i === milestones.length - 1 || saving}
                onClick={() => save(move(milestones, i, i + 1))}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setEditing({ index: i, draft: structuredClone(m) });
              }}
              className="min-w-0 flex-1 rounded-control px-2 py-1 text-left hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-ink">{m.label}</span>
                {m.archived && <StatusChip>Archivé</StatusChip>}
              </span>
              <span className="block text-[13px] text-ink-muted">{ruleLabel(m)}</span>
              {m.steps.some((s) => !s.archived) && (
                <span className="block text-[13px] text-ink-muted">
                  {m.steps
                    .filter((s) => !s.archived)
                    .map((s) => s.label)
                    .join(" · ")}
                </span>
              )}
              <span className="block text-[13px] text-ink-subtle">Cochent : {editorsLabel(m)}</span>
            </button>
          </li>
        ))}
      </ul>

      <Button
        variant="secondary"
        className="self-start"
        disabled={saving}
        onClick={() => {
          setError(null);
          setEditing({ index: null, draft: structuredClone(EMPTY) });
        }}
      >
        <Plus aria-hidden="true" className="size-4" strokeWidth={1.75} />
        Ajouter un jalon
      </Button>

      {draft && (
        <Modal open onClose={() => setEditing(null)} title={editing.index === null ? "Nouveau jalon" : `Jalon « ${draft.label || "…"} »`}>
          <div className="flex flex-col gap-4">
            {error && <Alert tone="danger">{error}</Alert>}
            <Input label="Libellé" required maxLength={80} value={draft.label} onChange={(e) => setDraft({ label: e.target.value })} />
            <Textarea
              label="Description (facultatif)"
              rows={2}
              maxLength={300}
              value={draft.description ?? ""}
              onChange={(e) => setDraft({ description: e.target.value || null })}
            />
            <CheckboxGroup
              label="Qui peut cocher, en plus de l'administration et du secrétariat"
              options={JOURNEY_EDITORS.map((e) => ({ value: e, label: JOURNEY_EDITOR_LABELS[e] }))}
              selected={draft.editors}
              onChange={(v) => setDraft({ editors: JOURNEY_EDITORS.filter((e) => v.includes(e)) })}
            />

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-semibold text-ink">Étapes</legend>
              <p className="text-[13px] text-ink-muted">
                Sans étape, le jalon est simplement atteint ou non. Avec des étapes, chacune se coche séparément.
              </p>
              {draft.steps.map((s, i) => (
                <div key={s.id ?? `new-${i}`} className="flex items-end gap-1">
                  <Input
                    className="min-w-0 flex-1"
                    label={`Étape ${i + 1}${s.archived ? " (archivée)" : ""}`}
                    maxLength={80}
                    value={s.label}
                    onChange={(e) => setStep(i, { label: e.target.value })}
                  />
                  <IconButton
                    size="sm"
                    icon={ArrowUp}
                    aria-label={`Monter l'étape ${i + 1}`}
                    disabled={i === 0}
                    onClick={() => setDraft({ steps: move(draft.steps, i, i - 1) })}
                  />
                  <IconButton
                    size="sm"
                    icon={ArrowDown}
                    aria-label={`Descendre l'étape ${i + 1}`}
                    disabled={i === draft.steps.length - 1}
                    onClick={() => setDraft({ steps: move(draft.steps, i, i + 1) })}
                  />
                  {s.used > 0 ? (
                    <Button variant="ghost" size="sm" onClick={() => setStep(i, { archived: !s.archived })}>
                      {s.archived ? "Rétablir" : "Archiver"}
                    </Button>
                  ) : (
                    <IconButton
                      size="sm"
                      icon={Trash2}
                      aria-label={`Retirer l'étape ${i + 1}`}
                      onClick={() => setDraft({ steps: draft.steps.filter((_, j) => j !== i) })}
                    />
                  )}
                </div>
              ))}
              {draft.used > 0 && draft.steps.length === 0 ? (
                <p className="text-[13px] text-ink-subtle">
                  Ce jalon a déjà été coché : pour le suivre par étapes, créez un autre jalon et archivez celui-ci.
                </p>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="self-start"
                  onClick={() => setDraft({ steps: [...draft.steps, { label: "", description: null, archived: false, used: 0 }] })}
                >
                  <Plus aria-hidden="true" className="size-4" strokeWidth={1.75} />
                  Ajouter une étape
                </Button>
              )}
            </fieldset>

            {activeSteps > 1 && (
              <Select
                label="Le jalon est atteint quand"
                value={draft.minSteps === null || draft.minSteps >= activeSteps ? "" : String(draft.minSteps)}
                onChange={(e) => setDraft({ minSteps: e.target.value ? Number(e.target.value) : null })}
                options={[
                  { value: "", label: "Toutes les étapes sont faites" },
                  ...Array.from({ length: activeSteps - 1 }, (_, k) => k + 1).map((n) => ({
                    value: String(n),
                    label: `Au moins ${n} étape${n > 1 ? "s" : ""} sur ${activeSteps}`,
                  })),
                ]}
              />
            )}

            {editing.index !== null && draft.used > 0 && (
              <Switch
                label="Archivé"
                description="Retiré des dossiers, des filtres et des statistiques ; les coches sont conservées."
                checked={draft.archived}
                onChange={(v) => setDraft({ archived: v })}
              />
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              {editing.index !== null && draft.used === 0 ? (
                <Button variant="danger" onClick={removeDraft} disabled={saving}>
                  Supprimer le jalon
                </Button>
              ) : (
                <span />
              )}
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button variant="secondary" onClick={() => setEditing(null)} disabled={saving}>
                  Annuler
                </Button>
                <Button onClick={submitDraft} disabled={saving || !draft.label.trim()}>
                  {saving ? "Enregistrement en cours…" : "Enregistrer"}
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
