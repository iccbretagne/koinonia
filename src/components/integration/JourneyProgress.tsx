"use client";

import { useState } from "react";
import { Checkbox, StatusChip, useToast } from "@/components/ui";
import {
  journeyScore,
  milestoneChipLabel,
  milestoneState,
  type JourneyMilestoneDef,
  type JourneyProgressRow,
  type MilestoneStatus,
} from "@/modules/integration/schemas";

function day(d: string | Date | null) {
  return d ? new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }) : null;
}

const tone = (s: MilestoneStatus) => (s === "done" ? "success" : s === "partial" ? "warning" : "neutral");
const srState = (s: MilestoneStatus) => (s === "done" ? " (atteint)" : s === "partial" ? " (en cours)" : " (non atteint)");

/** Pastilles des jalons : neutre, « Formation 2/4 » en cours, ou atteint (spec 102). */
export function JourneyBadges({
  milestones,
  progress,
}: {
  readonly milestones: readonly JourneyMilestoneDef[];
  readonly progress: readonly JourneyProgressRow[];
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {milestones.map((m) => {
        const s = milestoneState(m, progress);
        return (
          <StatusChip key={m.id} tone={tone(s.status)}>
            {milestoneChipLabel(m, s)}
            <span className="sr-only">{srState(s.status)}</span>
          </StatusChip>
        );
      })}
    </div>
  );
}

/** Barre d'avancement : un jalon en cours compte pour sa part d'étapes. */
export function JourneyBar({
  milestones,
  progress,
}: {
  readonly milestones: readonly JourneyMilestoneDef[];
  readonly progress: readonly JourneyProgressRow[];
}) {
  const done = milestones.filter((m) => milestoneState(m, progress).status === "done").length;
  const pct = Math.round(journeyScore(milestones, progress) * 100);
  return (
    <div
      className="h-1.5 overflow-hidden rounded-full bg-line"
      role="img"
      aria-label={`${done} jalon${done > 1 ? "s" : ""} atteint${done > 1 ? "s" : ""} sur ${milestones.length}`}
    >
      <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
    </div>
  );
}

/**
 * Jalons d'une personne, cochables selon le paramétrage (spec 102) : une case par jalon simple,
 * une par étape d'un jalon à étapes. Lecture seule pour les jalons hors des droits de l'appelant.
 */
export default function JourneyProgressCard({
  journeyId,
  milestones,
  initial,
  editable,
  onChange,
}: {
  readonly journeyId: string;
  readonly milestones: readonly JourneyMilestoneDef[];
  readonly initial: readonly JourneyProgressRow[];
  /** Jalons que l'appelant peut cocher. */
  readonly editable: readonly string[];
  readonly onChange?: (progress: JourneyProgressRow[]) => void;
}) {
  const [progress, setProgress] = useState<readonly JourneyProgressRow[]>(initial);
  const [saving, setSaving] = useState<string | null>(null);
  const toast = useToast();
  const reached = new Map(progress.map((p) => [p.key, p.reachedAt]));

  async function save(milestoneId: string, stepId: string | null, value: boolean) {
    setSaving(stepId ?? milestoneId);
    try {
      const res = await fetch(`/api/integration/parcours/${journeyId}/progress`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ milestoneId, stepId, reached: value }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? "Enregistrement impossible");
      setProgress(json as JourneyProgressRow[]);
      onChange?.(json as JourneyProgressRow[]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Enregistrement impossible");
    } finally {
      setSaving(null);
    }
  }

  if (milestones.length === 0) {
    return <p className="text-sm text-ink-muted">Aucun jalon paramétré pour le suivi.</p>;
  }

  return (
    <ul className="flex flex-col divide-y divide-line rounded-card border border-line">
      {milestones.map((m) => {
        const canEdit = editable.includes(m.id);
        const s = milestoneState(m, progress);
        if (m.steps.length === 0) {
          const at = reached.get(m.id) ?? null;
          return (
            <li key={m.id} className="px-3 py-1">
              <label className="flex min-h-11 items-center gap-3 text-[15px] text-ink">
                <Checkbox
                  checked={at !== null}
                  disabled={!canEdit || saving !== null}
                  onChange={(e) => save(m.id, null, e.target.checked)}
                />
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{m.label}</span>
                  {m.description && <span className="block text-[13px] text-ink-muted">{m.description}</span>}
                </span>
                {at && <span className="whitespace-nowrap text-[13px] text-ink-subtle">{day(at)}</span>}
              </label>
            </li>
          );
        }
        return (
          <li key={m.id} className="px-3 py-2">
            <div className="flex min-h-9 items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-ink">{m.label}</p>
                {m.description && <p className="text-[13px] text-ink-muted">{m.description}</p>}
              </div>
              <StatusChip tone={tone(s.status)}>
                {s.status === "done" ? "Atteint" : `${s.done}/${s.needed}`}
                <span className="sr-only">{srState(s.status)}</span>
              </StatusChip>
            </div>
            <ul className="mt-1 flex flex-col">
              {m.steps.map((step) => {
                const at = reached.get(step.id) ?? null;
                return (
                  <li key={step.id}>
                    <label className="flex min-h-11 items-center gap-3 pl-2 text-[15px] text-ink">
                      <Checkbox
                        checked={at !== null}
                        disabled={!canEdit || saving !== null}
                        onChange={(e) => save(m.id, step.id, e.target.checked)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{step.label}</span>
                        {step.description && <span className="text-ink-muted"> · {step.description}</span>}
                      </span>
                      {at && <span className="whitespace-nowrap text-[13px] text-ink-subtle">{day(at)}</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
