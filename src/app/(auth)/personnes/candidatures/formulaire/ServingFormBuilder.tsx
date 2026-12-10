"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Alert, Button, Checkbox, ConfirmModal, IconButton, Input, Select, StatusChip, Switch, TabPanel, Tabs, Textarea, useToast } from "@/components/ui";
import {
  ADDABLE_QUESTION_TYPES,
  CONSENT_VARIABLES,
  IDENTITY_ROLE_RULES,
  SERVING_CHOICE_TYPES,
  SERVING_QUESTION_TYPE_LABELS,
  allQuestions,
  canBeConditionParent,
  definitionErrors,
  type ServingFormDefinition,
  type ServingQuestion,
  type ServingQuestionType,
  type ServingSection,
} from "@/modules/serving/schemas";
import type { ServingFormView } from "@/modules/serving";
import ServingForm from "@/app/servir/[churchSlug]/ServingForm";

/**
 * Construction du formulaire de candidature de l'église (spec 103) : sections, questions,
 * libellés de fiche, « Afficher dans le PDF », brouillon, aperçu et mise en ligne. Les questions
 * d'identité (prénom, nom, date de naissance, téléphone, email, photo) se reformulent et se
 * déplacent, mais ne se suppriment pas.
 */

type Tab = "construction" | "apercu";

const newKey = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" });

function ConditionEditor({
  q,
  previous,
  disabled,
  onChange,
}: {
  readonly q: ServingQuestion;
  readonly previous: readonly ServingQuestion[];
  readonly disabled: boolean;
  readonly onChange: (q: ServingQuestion) => void;
}) {
  const eligible = previous.filter(canBeConditionParent);
  if (eligible.length === 0 || q.role) return null;
  const parent = eligible.find((p) => p.key === q.condition?.questionKey);
  const values = parent
    ? parent.type === "YES_NO"
      ? [
          { value: "true", label: "Oui" },
          { value: "false", label: "Non" },
        ]
      : (parent.choices ?? []).map((c) => ({ value: c.key, label: c.label || "(choix sans libellé)" }))
    : [];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Select
        label="Afficher seulement si…"
        value={q.condition?.questionKey ?? ""}
        placeholder="Toujours afficher"
        disabled={disabled}
        options={eligible.map((p) => ({ value: p.key, label: p.label || "(question sans libellé)" }))}
        onChange={(e) => onChange({ ...q, condition: e.target.value ? { questionKey: e.target.value, value: "" } : null })}
      />
      {parent && (
        <Select
          label="…vaut"
          value={q.condition?.value ?? ""}
          placeholder="Choisir…"
          disabled={disabled}
          options={values}
          onChange={(e) => onChange({ ...q, condition: { questionKey: parent.key, value: e.target.value } })}
        />
      )}
    </div>
  );
}

function QuestionCard({
  q,
  index,
  count,
  previous,
  sections,
  sectionKey,
  readOnly,
  onChange,
  onMove,
  onMoveTo,
  onRemove,
}: {
  readonly q: ServingQuestion;
  readonly index: number;
  readonly count: number;
  readonly previous: readonly ServingQuestion[];
  readonly sections: readonly ServingSection[];
  readonly sectionKey: string;
  readonly readOnly: boolean;
  readonly onChange: (q: ServingQuestion) => void;
  readonly onMove: (delta: number) => void;
  readonly onMoveTo: (sectionKey: string) => void;
  readonly onRemove: () => void;
}) {
  const rule = q.role ? IDENTITY_ROLE_RULES[q.role] : null;
  const isChoice = SERVING_CHOICE_TYPES.includes(q.type);
  const lockedRequired = rule?.required === true;
  const sheet = q.sheet ?? {};
  const setSheet = (patch: Partial<NonNullable<ServingQuestion["sheet"]>>) => onChange({ ...q, sheet: { ...sheet, ...patch } });
  const name = q.label || `Question ${index + 1}`;
  return (
    <li className="space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[13px] font-semibold text-ink-muted">Question {index + 1}</p>
          {rule && <StatusChip tone="info">Requise par les candidatures</StatusChip>}
        </div>
        {!readOnly && (
          <div className="flex gap-1">
            <IconButton icon={ArrowUp} aria-label={`Monter « ${name} »`} disabled={index === 0} onClick={() => onMove(-1)} />
            <IconButton icon={ArrowDown} aria-label={`Descendre « ${name} »`} disabled={index === count - 1} onClick={() => onMove(1)} />
            <IconButton icon={Trash2} aria-label={`Supprimer « ${name} »`} disabled={!!rule} onClick={onRemove} />
          </div>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
        <Input label="Libellé" value={q.label} maxLength={300} disabled={readOnly} onChange={(e) => onChange({ ...q, label: e.target.value })} />
        <Select
          label="Type"
          value={q.type}
          disabled={readOnly || !!rule}
          options={(rule ? [q.type] : ADDABLE_QUESTION_TYPES).map((t) => ({ value: t, label: SERVING_QUESTION_TYPE_LABELS[t] }))}
          onChange={(e) => {
            const type = e.target.value as ServingQuestionType;
            const choiceType = SERVING_CHOICE_TYPES.includes(type);
            onChange({
              ...q,
              type,
              choices: choiceType ? (q.choices?.length ? q.choices : [{ key: newKey("c"), label: "" }]) : undefined,
              config: undefined,
            });
          }}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Aide (facultatif)" value={q.help ?? ""} maxLength={500} disabled={readOnly} onChange={(e) => onChange({ ...q, help: e.target.value || undefined })} />
        <Input
          label="Précision après le libellé (facultatif)"
          hint="Ex : « églises ICC, facultatif »"
          value={q.note ?? ""}
          maxLength={150}
          disabled={readOnly}
          onChange={(e) => onChange({ ...q, note: e.target.value || undefined })}
        />
      </div>
      {q.type === "NUMBER" && (
        <div className="grid gap-3 sm:grid-cols-2">
          {(["min", "max"] as const).map((b) => (
            <Input
              key={b}
              label={b === "min" ? "Minimum (facultatif)" : "Maximum (facultatif)"}
              type="number"
              disabled={readOnly}
              value={q.config?.[b]?.toString() ?? ""}
              onChange={(e) => onChange({ ...q, config: { ...q.config, [b]: e.target.value === "" ? undefined : Number(e.target.value) } })}
            />
          ))}
        </div>
      )}
      {isChoice && (
        <div className="space-y-2">
          <p className="text-[13px] font-semibold text-ink-muted">Choix</p>
          {(q.choices ?? []).map((c, i) => (
            <div key={c.key} className="grid grid-cols-[1fr_44px] items-end gap-2">
              <Input
                label={`Choix ${i + 1}`}
                hideLabel
                value={c.label}
                maxLength={200}
                disabled={readOnly}
                onChange={(e) => onChange({ ...q, choices: (q.choices ?? []).map((x) => (x.key === c.key ? { ...x, label: e.target.value } : x)) })}
              />
              {!readOnly && (
                <IconButton
                  icon={Trash2}
                  aria-label={`Supprimer le choix ${i + 1}`}
                  disabled={(q.choices ?? []).length <= 1}
                  onClick={() => onChange({ ...q, choices: (q.choices ?? []).filter((x) => x.key !== c.key) })}
                />
              )}
            </div>
          ))}
          {!readOnly && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ ...q, choices: [...(q.choices ?? []), { key: newKey("c"), label: "" }] })}>
              <Plus className="size-4" aria-hidden="true" /> Ajouter un choix
            </Button>
          )}
        </div>
      )}
      <ConditionEditor q={q} previous={previous} disabled={readOnly} onChange={onChange} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Libellé sur la fiche et le PDF (facultatif)"
          hint="Par défaut, le libellé de la question."
          value={sheet.label ?? ""}
          maxLength={150}
          disabled={readOnly}
          onChange={(e) => setSheet({ label: e.target.value || undefined })}
        />
        <Select
          label="Section"
          value={sectionKey}
          disabled={readOnly}
          options={sections.map((s) => ({ value: s.key, label: s.title || "(section sans titre)" }))}
          onChange={(e) => onMoveTo(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="flex min-h-11 items-center gap-3">
          <Checkbox
            checked={q.required}
            disabled={readOnly || lockedRequired}
            onChange={(e) => onChange({ ...q, required: e.target.checked })}
          />
          <span className="text-[15px] text-ink">Réponse obligatoire</span>
        </label>
        {(q.role === "phone" || q.role === "email") && (
          <p className="text-[13px] text-ink-muted">Le candidat doit toujours donner au moins un téléphone ou un email.</p>
        )}
        {q.type !== "PHOTO" && (
          <label className="flex min-h-11 items-center gap-3">
            <Checkbox checked={q.half === true} disabled={readOnly} onChange={(e) => onChange({ ...q, half: e.target.checked || undefined })} />
            <span className="text-[15px] text-ink">Demi-largeur (à côté de la question voisine)</span>
          </label>
        )}
        {q.type !== "PHOTO" && q.role !== "firstName" && q.role !== "lastName" && (
          <Switch
            label="Afficher dans le PDF"
            checked={sheet.pdf !== false}
            disabled={readOnly}
            onChange={(next) => setSheet({ pdf: next ? undefined : false })}
          />
        )}
      </div>
    </li>
  );
}

interface Props {
  readonly churchId: string;
  readonly churchName: string;
  readonly retentionMonths: number;
  readonly initial: ServingFormView;
}

export default function ServingFormBuilder({ churchId, churchName, retentionMonths, initial }: Props) {
  const idBase = useId();
  const toast = useToast();
  const [view, setView] = useState(initial);
  const [def, setDef] = useState<ServingFormDefinition>(initial.draft?.definition ?? initial.published.definition);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("construction");
  const [newType, setNewType] = useState<Record<string, ServingQuestionType>>({});
  const [confirm, setConfirm] = useState<null | "publish" | "discard" | { removeSection: string }>(null);
  const readOnly = !view.canEdit;

  // Garde de sortie : modifications non enregistrées.
  useEffect(() => {
    if (!dirty) return;
    const guard = (e: BeforeUnloadEvent) => e.preventDefault();
    globalThis.addEventListener("beforeunload", guard);
    return () => globalThis.removeEventListener("beforeunload", guard);
  }, [dirty]);

  const problems = useMemo(() => definitionErrors(def), [def]);
  const questions = useMemo(() => allQuestions(def), [def]);

  function update(next: ServingFormDefinition) {
    setDef(next);
    setDirty(true);
    setError(null);
  }
  const updateSection = (key: string, patch: (s: ServingSection) => ServingSection) =>
    update({ ...def, sections: def.sections.map((s) => (s.key === key ? patch(s) : s)) });

  async function call(method: "PUT" | "POST", body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/serving/form", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ churchId, baseRevision: view.revision, ...body }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.details?.[0] ? `${json.details[0].field} : ${json.details[0].message}` : (json.error ?? "Une erreur est survenue."));
        return false;
      }
      const fresh = await fetch(`/api/serving/form?churchId=${encodeURIComponent(churchId)}`).then((r) => r.json());
      setView(fresh);
      setDef(fresh.draft?.definition ?? fresh.published.definition);
      setDirty(false);
      return true;
    } catch {
      setError("Erreur réseau : réessaie dans un instant.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (await call("PUT", { definition: def })) toast.success("Brouillon enregistré");
  }
  async function publish() {
    setConfirm(null);
    if (await call("POST", { action: "publish" })) toast.success("Formulaire mis en ligne");
  }
  async function discard() {
    setConfirm(null);
    if (await call("POST", { action: "discard" })) toast.success("Brouillon abandonné");
  }

  function moveQuestion(sectionKey: string, index: number, delta: number) {
    updateSection(sectionKey, (s) => {
      const qs = [...s.questions];
      const [q] = qs.splice(index, 1);
      qs.splice(index + delta, 0, q);
      return { ...s, questions: qs };
    });
  }
  function moveToSection(from: string, key: string, to: string) {
    if (from === to) return;
    const q = def.sections.find((s) => s.key === from)?.questions.find((x) => x.key === key);
    if (!q) return;
    update({
      ...def,
      sections: def.sections.map((s) =>
        s.key === from ? { ...s, questions: s.questions.filter((x) => x.key !== key) } : s.key === to ? { ...s, questions: [...s.questions, q] } : s
      ),
    });
  }
  function moveSection(index: number, delta: number) {
    const sections = [...def.sections];
    const [s] = sections.splice(index, 1);
    sections.splice(index + delta, 0, s);
    update({ ...def, sections });
  }
  function addQuestion(sectionKey: string) {
    const type = newType[sectionKey] ?? "SHORT_TEXT";
    const q: ServingQuestion = {
      key: newKey("q"),
      type,
      label: "",
      required: false,
      ...(SERVING_CHOICE_TYPES.includes(type) ? { choices: [{ key: newKey("c"), label: "" }] } : {}),
    };
    updateSection(sectionKey, (s) => ({ ...s, questions: [...s.questions, q] }));
  }

  const pending = !!view.draft || dirty;
  const published = view.published;

  return (
    <div className="space-y-4">
      <Alert tone={pending ? "warning" : "info"}>
        {published.number === 0
          ? "En ligne : formulaire d'origine (aucune modification mise en ligne)."
          : `En ligne : version ${published.number}${published.publishedAt ? ` du ${fmtDate(published.publishedAt)}` : ""}.`}{" "}
        {view.draft &&
          `Brouillon non mis en ligne${view.draft.updatedAt ? `, modifié le ${fmtDate(view.draft.updatedAt)}` : ""}${view.draft.updatedBy ? ` par ${view.draft.updatedBy}` : ""}.`}
        {dirty && " Modifications non enregistrées."}
        {readOnly && " Lecture seule : seuls l'administration et les responsables du PVS modifient ce formulaire."}
      </Alert>

      {error && <Alert tone="danger">{error}</Alert>}

      {!readOnly && (
        <div className="sticky top-0 z-10 flex flex-wrap gap-2 rounded-card border border-line bg-surface p-3 shadow-card">
          <Button type="button" onClick={save} disabled={busy || !dirty || problems.length > 0}>
            {busy ? "Enregistrement…" : "Enregistrer le brouillon"}
          </Button>
          <Button type="button" variant="secondary" onClick={() => setConfirm("publish")} disabled={busy || dirty || !view.draft}>
            Mettre en ligne
          </Button>
          <Button type="button" variant="ghost" onClick={() => setConfirm("discard")} disabled={busy || !view.draft}>
            Abandonner le brouillon
          </Button>
          {dirty && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setDef(view.draft?.definition ?? published.definition);
                setDirty(false);
              }}
              disabled={busy}
            >
              Annuler mes modifications
            </Button>
          )}
        </div>
      )}

      {problems.length > 0 && (
        <Alert tone="warning">
          <p className="font-semibold">À corriger avant d&apos;enregistrer :</p>
          <ul className="list-disc pl-5">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </Alert>
      )}

      <Tabs
        idBase={idBase}
        ariaLabel="Formulaire de candidature"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "construction", label: "Construction" },
          { value: "apercu", label: "Aperçu" },
        ]}
      />
      <TabPanel idBase={idBase} value={tab}>
        {tab === "apercu" ? (
          <div className="mx-auto max-w-xl rounded-card border border-line bg-bg p-4">
            <ServingForm
              churchSlug=""
              churchName={churchName}
              retentionMonths={retentionMonths}
              turnstileSiteKey=""
              form={{ ref: "apercu", definition: def }}
              preview
            />
          </div>
        ) : (
          <div className="space-y-6">
            {def.sections.map((section, si) => {
              const hasRole = section.questions.some((q) => q.role);
              return (
                <section key={section.key} className="space-y-3 rounded-card border border-line bg-surface-sunken p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-[17px] font-semibold text-ink">{section.title || "(section sans titre)"}</h2>
                    {!readOnly && (
                      <div className="flex gap-1">
                        <IconButton icon={ArrowUp} aria-label={`Monter la section « ${section.title} »`} disabled={si === 0} onClick={() => moveSection(si, -1)} />
                        <IconButton
                          icon={ArrowDown}
                          aria-label={`Descendre la section « ${section.title} »`}
                          disabled={si === def.sections.length - 1}
                          onClick={() => moveSection(si, 1)}
                        />
                        <IconButton
                          icon={Trash2}
                          aria-label={`Supprimer la section « ${section.title} »`}
                          disabled={hasRole || def.sections.length <= 1}
                          onClick={() => setConfirm({ removeSection: section.key })}
                        />
                      </div>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Titre sur le formulaire"
                      value={section.title}
                      maxLength={150}
                      disabled={readOnly}
                      onChange={(e) => updateSection(section.key, (s) => ({ ...s, title: e.target.value }))}
                    />
                    <Input
                      label="Titre sur la fiche et le PDF (facultatif)"
                      value={section.sheetTitle ?? ""}
                      maxLength={150}
                      disabled={readOnly}
                      onChange={(e) => updateSection(section.key, (s) => ({ ...s, sheetTitle: e.target.value || undefined }))}
                    />
                  </div>
                  <Textarea
                    label="Introduction (facultatif)"
                    value={section.intro ?? ""}
                    maxLength={2000}
                    disabled={readOnly}
                    onChange={(e) => updateSection(section.key, (s) => ({ ...s, intro: e.target.value || undefined }))}
                  />
                  <ol className="space-y-3">
                    {section.questions.map((q, qi) => (
                      <QuestionCard
                        key={q.key}
                        q={q}
                        index={qi}
                        count={section.questions.length}
                        previous={questions.slice(0, questions.indexOf(q))}
                        sections={def.sections}
                        sectionKey={section.key}
                        readOnly={readOnly}
                        onChange={(next) => updateSection(section.key, (s) => ({ ...s, questions: s.questions.map((x) => (x.key === q.key ? next : x)) }))}
                        onMove={(delta) => moveQuestion(section.key, qi, delta)}
                        onMoveTo={(to) => moveToSection(section.key, q.key, to)}
                        onRemove={() => updateSection(section.key, (s) => ({ ...s, questions: s.questions.filter((x) => x.key !== q.key) }))}
                      />
                    ))}
                  </ol>
                  {!readOnly && (
                    <div className="flex flex-wrap items-end gap-2">
                      <Select
                        label="Type de la nouvelle question"
                        value={newType[section.key] ?? "SHORT_TEXT"}
                        options={ADDABLE_QUESTION_TYPES.map((t) => ({ value: t, label: SERVING_QUESTION_TYPE_LABELS[t] }))}
                        onChange={(e) => setNewType((m) => ({ ...m, [section.key]: e.target.value as ServingQuestionType }))}
                      />
                      <Button type="button" variant="secondary" onClick={() => addQuestion(section.key)}>
                        <Plus className="size-4" aria-hidden="true" /> Ajouter une question
                      </Button>
                    </div>
                  )}
                </section>
              );
            })}

            {!readOnly && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => update({ ...def, sections: [...def.sections, { key: newKey("s"), title: "Nouvelle section", questions: [] }] })}
              >
                <Plus className="size-4" aria-hidden="true" /> Ajouter une section
              </Button>
            )}

            <section className="space-y-3 rounded-card border border-line bg-surface-sunken p-4">
              <h2 className="font-display text-[17px] font-semibold text-ink">Qui verra ta fiche ?</h2>
              <p className="text-[13px] text-ink-muted">
                Section obligatoire, toujours en fin de formulaire, avec la case d&apos;accord du candidat. Seule
                l&apos;introduction se modifie ; {CONSENT_VARIABLES.join(" et ")} sont remplacés par le nom de
                l&apos;église et la durée de conservation réglée dans les paramètres.
              </p>
              <Textarea
                label="Introduction"
                value={def.consent.intro}
                maxLength={2000}
                disabled={readOnly}
                onChange={(e) => update({ ...def, consent: { intro: e.target.value } })}
              />
            </section>
          </div>
        )}
      </TabPanel>

      <ConfirmModal
        open={confirm === "publish"}
        title="Mettre en ligne ce formulaire ?"
        message="Les prochains candidats rempliront cette version. Les candidatures déjà reçues gardent leurs questions et leurs réponses."
        confirmLabel="Mettre en ligne"
        variant="primary"
        confirming={busy}
        onConfirm={publish}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmModal
        open={confirm === "discard"}
        title="Abandonner le brouillon ?"
        message="Les modifications non mises en ligne sont perdues ; le formulaire revient à la version en ligne."
        confirmLabel="Abandonner"
        confirming={busy}
        onConfirm={discard}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmModal
        open={typeof confirm === "object" && confirm !== null}
        title="Supprimer cette section ?"
        message="La section et ses questions sont retirées du brouillon. Les candidatures déjà reçues ne changent pas."
        confirmLabel="Supprimer"
        onConfirm={() => {
          if (confirm && typeof confirm === "object") update({ ...def, sections: def.sections.filter((s) => s.key !== confirm.removeSection) });
          setConfirm(null);
        }}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
