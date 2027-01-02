"use client";

import { SubmitEvent, useId, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AttachmentManager, { type AttachmentItem } from "@/app/(auth)/finances/components/AttachmentManager";
import { Alert, Button, Input, Select, Textarea, buttonClasses, fieldLabelClasses, useToast } from "@/components/ui";
import { paths } from "@/lib/paths";
import { DEFAULT_SHUTTLE_VENDOR, NATURES_WITH_VENDOR, SHUTTLE_NATURES, SHUTTLE_NATURE_LABELS, isShuttleNature } from "@/modules/accounting/schemas";

interface Department {
  id: string;
  name: string;
  function?: string | null;
  ministry: { name: string };
}

export interface CorrectionSource {
  id: string;
  type: "EXPENSE_REPORT" | "BUDGET_ADVANCE";
  departmentId: string | null;
  label: string;
  description: string | null;
  amount: string;
  attachmentCount: number;
}

/** Complément d'un dépassement (spec 078) : note de frais liée aux factures d'une avance. */
export interface ComplementSource {
  justificationId: string;
  label: string;
  departmentId: string | null;
  remaining: number;
}

/** Demande en attente que son demandeur modifie (spec 098). */
export interface EditSource {
  id: string;
  type: "EXPENSE_REPORT" | "BUDGET_ADVANCE";
  departmentId: string | null;
  label: string;
  description: string | null;
  amount: string;
  /** Note issue de la navette : montant, type et département verrouillés. */
  fromShuttle: boolean;
  /** Occurrence d'une série : garde un département. */
  inSeries: boolean;
  /** Complément d'un dépassement : reste une note de frais. */
  isComplement: boolean;
  shuttleNature?: string | null;
  shuttleVendor?: string | null;
  shuttleLiters?: number | null;
  shuttleKm?: number | null;
}

interface Props {
  readonly departments: Department[];
  readonly edit?: EditSource | null;
  readonly complement?: ComplementSource | null;
  /** Demande rejetée à corriger : pré-remplit le formulaire et lie la nouvelle demande. */
  readonly correction?: CorrectionSource | null;
  /** Page de retour après soumission (spec 043 : "/requests" si on vient de Mes demandes). */
  readonly redirectTo?: string;
}

type RequestMode = "one_shot" | "recurring";

export default function NewRequestForm({ departments, correction, complement, edit, redirectTo = paths.accounting.requests() }: Props) {
  const router = useRouter();
  const toast = useToast();
  const id = useId();
  const [mode, setMode] = useState<RequestMode>("one_shot");
  const source = edit ?? correction;
  const [type, setType] = useState<"EXPENSE_REPORT" | "BUDGET_ADVANCE">(source?.type ?? "EXPENSE_REPORT");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);

  const [form, setForm] = useState({
    // Correction ou modification : "" = demande personnelle (sans département), comme dans le sélecteur
    departmentId: source ? (source.departmentId ?? "") : complement ? (complement.departmentId ?? "") : (departments[0]?.id ?? ""),
    label:        source?.label ?? (complement ? `Complément — ${complement.label}` : ""),
    description:  source?.description ?? "",
    amount:       source?.amount ?? (complement ? String(complement.remaining) : ""),
  });
  // Précisions de la Navette (décision du 2 janvier 2027), proposées pour ce département seulement.
  const [shuttle, setShuttle] = useState({
    nature: edit?.shuttleNature ?? "",
    vendor: edit?.shuttleVendor ?? DEFAULT_SHUTTLE_VENDOR,
    liters: edit?.shuttleLiters ? String(edit.shuttleLiters) : "",
    km:     edit?.shuttleKm ? String(edit.shuttleKm) : "",
  });
  const isShuttle = departments.find((d) => d.id === form.departmentId)?.function === "NAVETTE";
  const shuttleNature = isShuttle && isShuttleNature(shuttle.nature) ? shuttle.nature : null;
  const shuttleBody = {
    shuttleNature,
    shuttleVendor: shuttleNature && NATURES_WITH_VENDOR.includes(shuttleNature) ? shuttle.vendor || null : null,
    shuttleLiters: shuttleNature === "FUEL" && shuttle.liters ? Number.parseFloat(shuttle.liters) : null,
    shuttleKm:     shuttleNature === "MILEAGE" && shuttle.km ? Number.parseInt(shuttle.km) : null,
  };
  const [recurrence, setRecurrence] = useState({
    every:     "1",
    unit:      "MONTH" as "WEEK" | "MONTH",
    firstDate: "",
  });

  // Pour les avances récurrentes (série), un département est obligatoire
  const isRecurringMode = mode === "recurring";
  const departmentRequired = isRecurringMode || !!edit?.inSeries;
  const locked = !!edit?.fromShuttle;

  function set(field: string, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const amount = Number.parseFloat(form.amount);
      if (Number.isNaN(amount) || amount <= 0) { setError("Montant invalide"); setLoading(false); return; }

      let res: Response;
      if (edit) {
        res = await fetch(`/api/accounting/requests/${edit.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action:       "edit",
            type,
            departmentId: form.departmentId || null, // null = personnel sans département
            label:        form.label,
            description:  form.description || null,
            amount,
            ...shuttleBody,
          }),
        });
      } else if (mode === "recurring") {
        res = await fetch("/api/accounting/series", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            departmentId:        form.departmentId,
            label:               form.label,
            description:         form.description || undefined,
            amount,
            recurrenceEvery:     Number.parseInt(recurrence.every),
            recurrenceUnit:      recurrence.unit,
            firstOccurrenceDate: new Date(recurrence.firstDate).toISOString(),
          }),
        });
      } else {
        res = await fetch("/api/accounting/requests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type,
            departmentId:  form.departmentId || undefined, // undefined = personnel sans département
            label:         form.label,
            description:   form.description || undefined,
            amount,
            attachmentIds: attachments.map((a) => a.id),
            correctionOfId: correction?.id,
            overageOfJustificationId: complement?.justificationId,
            ...shuttleBody,
          }),
        });
      }

      const json = await res.json();
      if (!res.ok) { setError(json.error ?? "Erreur"); return; }
      if (edit) toast.success("Demande modifiée. La comptabilité est prévenue.");
      router.push(redirectTo);
      router.refresh();
    } catch { setError("Erreur réseau"); }
    finally { setLoading(false); }
  }

  const modeOptions = [
    { value: "one_shot",  label: "Note de frais",     desc: "Dépense déjà effectuée" },
    { value: "one_shot",  label: "Avance ponctuelle", desc: "Dépense à venir, une seule fois", type: "BUDGET_ADVANCE" as const },
    { value: "recurring", label: "Avance récurrente", desc: "Virement régulier planifié" },
  ].filter((opt) => !(correction || edit) || opt.value !== "recurring");

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {correction && (
        <Alert tone="warning" title={`Correction de « ${correction.label} ».`}>
          Les informations de la demande rejetée sont reprises, modifiez ce qui doit l&apos;être.
          {correction.attachmentCount > 0 && (
            <span className="mt-1 block">
              Les pièces jointes restent sur la demande rejetée : redéposez celles qui sont toujours valables.
            </span>
          )}
        </Alert>
      )}

      {edit?.fromShuttle && (
        <Alert tone="info" title="Note issue de la navette.">
          Le montant, le type et le département suivent la ligne de navette : seuls l&apos;intitulé et la
          description se modifient ici.
        </Alert>
      )}

      {complement && (
        <Alert tone="info" title={`Complément de « ${complement.label} ».`}>
          Jusqu&apos;à {complement.remaining.toLocaleString("fr-FR", { style: "currency", currency: "EUR" })}. Les factures
          déjà déposées le justifient, inutile de les joindre à nouveau.
        </Alert>
      )}

      {/* Mode */}
      {!complement && !locked && !edit?.isComplement && (
        <fieldset className="flex min-w-0 flex-col gap-1.5">
          <legend className={`${fieldLabelClasses} mb-1.5`}>Type de demande</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {modeOptions.map((opt) => {
              const isActive = mode === opt.value && (opt.type ? type === opt.type : type === "EXPENSE_REPORT" || opt.value === "recurring");
              return (
                <button
                  key={opt.label}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    setMode(opt.value as RequestMode);
                    if (opt.type) setType(opt.type);
                    else if (opt.value === "one_shot") setType("EXPENSE_REPORT");
                  }}
                  className={`flex min-h-11 flex-col rounded-control border px-4 py-3 text-left transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                    isActive ? "border-brand bg-brand-soft" : "border-control-line hover:bg-surface-sunken"
                  }`}
                >
                  <span className="font-display text-[15px] font-semibold leading-[22px] text-ink">{opt.label}</span>
                  <span className="mt-0.5 text-[13px] leading-[18px] text-ink-muted">{opt.desc}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Département */}
      <Select
        label="Département"
        hint={departmentRequired ? undefined : "Facultatif pour les notes de frais personnelles."}
        value={form.departmentId}
        onChange={(e) => set("departmentId", e.target.value)}
        required={departmentRequired}
        disabled={locked}
        options={[
          ...(departmentRequired ? [] : [{ value: "", label: "Personnel (sans département)" }]),
          ...departments.map((d) => ({ value: d.id, label: `${d.ministry.name} — ${d.name}` })),
        ]}
      />

      {/* Navette : nature de la dépense et précisions */}
      {isShuttle && mode !== "recurring" && (
        <fieldset className="flex min-w-0 flex-col gap-4 rounded-card border border-line p-4">
          <legend className="px-1 font-display text-[15px] font-semibold leading-[22px] text-ink">Navette</legend>
          <Select
            label="Nature de la dépense"
            value={shuttle.nature}
            onChange={(e) => setShuttle((v) => ({ ...v, nature: e.target.value }))}
            required
            options={[
              { value: "", label: "Choisir…" },
              ...SHUTTLE_NATURES.map((n) => ({ value: n, label: SHUTTLE_NATURE_LABELS[n] })),
            ]}
            hint={shuttleNature === "DEPOSIT" ? "La comptabilité suivra son retour jusqu'à la restitution par le loueur." : undefined}
          />
          {shuttleNature && NATURES_WITH_VENDOR.includes(shuttleNature) && (
            <Input label="Loueur ou fournisseur" value={shuttle.vendor} maxLength={100} onChange={(e) => setShuttle((v) => ({ ...v, vendor: e.target.value }))} />
          )}
          {shuttleNature === "FUEL" && (
            <Input label="Litres (facultatif)" type="number" inputMode="decimal" min={0.01} step={0.01} value={shuttle.liters} onChange={(e) => setShuttle((v) => ({ ...v, liters: e.target.value }))} />
          )}
          {shuttleNature === "MILEAGE" && (
            <Input label="Kilomètres" type="number" inputMode="numeric" min={1} step={1} required value={shuttle.km} onChange={(e) => setShuttle((v) => ({ ...v, km: e.target.value }))} />
          )}
        </fieldset>
      )}

      {/* Intitulé */}
      <Input
        label="Intitulé"
        type="text"
        value={form.label}
        onChange={(e) => set("label", e.target.value)}
        required
        maxLength={200}
        placeholder="ex : Achat matériel son — culte du 15 juin"
      />

      {/* Montant */}
      <Input
        label="Montant TTC (€)"
        type="number"
        inputMode="decimal"
        value={form.amount}
        onChange={(e) => set("amount", e.target.value)}
        required
        disabled={locked}
        min={0.01}
        step={0.01}
        placeholder="0,00"
      />

      {/* Récurrence */}
      {mode === "recurring" && (
        <fieldset className="flex min-w-0 flex-col gap-4">
          <legend className="mb-1 font-display text-[15px] font-semibold leading-[22px] text-ink">Récurrence</legend>
          <div className="flex flex-wrap items-end gap-3">
            <Input
              label="Tous les"
              type="number"
              value={recurrence.every}
              onChange={(e) => setRecurrence((r) => ({ ...r, every: e.target.value }))}
              min={1}
              max={99}
              className="w-24"
            />
            <Select
              label="Période"
              value={recurrence.unit}
              onChange={(e) => setRecurrence((r) => ({ ...r, unit: e.target.value as "WEEK" | "MONTH" }))}
              options={[
                { value: "WEEK", label: Number(recurrence.every) > 1 ? "semaines" : "semaine" },
                { value: "MONTH", label: "mois" },
              ]}
            />
          </div>
          <Input
            id={`${id}-first-date`}
            label="Date de la première occurrence"
            type="date"
            value={recurrence.firstDate}
            onChange={(e) => setRecurrence((r) => ({ ...r, firstDate: e.target.value }))}
            required={mode === "recurring"}
          />
        </fieldset>
      )}

      {/* Description */}
      <Textarea
        label="Description (facultatif)"
        value={form.description}
        onChange={(e) => set("description", e.target.value)}
        rows={3}
        placeholder="Détail de la dépense, contexte, références devis…"
      />

      {/* Pièces jointes : en modification, elles se gèrent sur la fiche de la demande */}
      {edit ? (
        <p className="text-[13px] leading-[18px] text-ink-muted">
          Les pièces jointes se gèrent sur la fiche de la demande.
        </p>
      ) : (
        <fieldset className="flex min-w-0 flex-col gap-1.5">
          <legend className={`${fieldLabelClasses} mb-1.5`}>Pièces jointes (reçu, facture, devis…)</legend>
          <AttachmentManager
            attachments={attachments}
            canUpload
            canDelete
            onChange={setAttachments}
          />
        </fieldset>
      )}

      {error && <Alert tone="danger" role="alert">{error}</Alert>}

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <Link href={redirectTo} className={buttonClasses("secondary", "md")}>Annuler</Link>
        <Button type="submit" disabled={loading}>
          {edit ? (loading ? "Enregistrement…" : "Enregistrer") : (loading ? "Envoi…" : "Envoyer la demande")}
        </Button>
      </div>
    </form>
  );
}
