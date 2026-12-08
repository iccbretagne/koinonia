"use client";

import { useState } from "react";
import { Checkbox, useToast } from "@/components/ui";

export interface TrainingData {
  pcnc001At: string | Date | null;
  pcnc101At: string | Date | null;
  pcnc201At: string | Date | null;
  rttAt: string | Date | null;
  assiduous: boolean;
  assiduousAt: string | Date | null;
}

const FORMATIONS = [
  { key: "pcnc001", column: "pcnc001At", label: "PCNC 001", hint: "Bienvenue dans le royaume" },
  { key: "pcnc101", column: "pcnc101At", label: "PCNC 101", hint: null },
  { key: "pcnc201", column: "pcnc201At", label: "PCNC 201", hint: null },
  { key: "rtt", column: "rttAt", label: "RTT", hint: null },
] as const;

function day(d: string | Date | null) {
  return d ? new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }) : null;
}

/**
 * Formations et assiduité d'un parcours (spec 100) : cases cochées par le pôle formation, la
 * Secrétaire, l'équipe MSDP ou le référent en charge ; lecture seule pour les autres.
 */
export default function TrainingCard({
  journeyId,
  initial,
  canEdit,
  compact = false,
}: {
  readonly journeyId: string;
  readonly initial: TrainingData;
  readonly canEdit: boolean;
  readonly compact?: boolean;
}) {
  const [data, setData] = useState(initial);
  const [saving, setSaving] = useState<string | null>(null);
  const toast = useToast();

  async function save(key: string, value: boolean) {
    setSaving(key);
    try {
      const res = await fetch(`/api/integration/parcours/${journeyId}/training`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: value }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? "Enregistrement impossible");
      setData(json as TrainingData);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Enregistrement impossible");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className={compact ? "space-y-3" : "grid gap-4 sm:grid-cols-2"}>
      <section aria-labelledby={`${journeyId}-formations`}>
        <h3 id={`${journeyId}-formations`} className="mb-2 text-sm font-semibold text-ink">
          Formations
        </h3>
        <ul className="flex flex-col gap-1">
          {FORMATIONS.map((f) => {
            const at = data[f.column];
            return (
              <li key={f.key}>
                <label className="flex min-h-11 items-center gap-3 text-[15px] text-ink">
                  <Checkbox
                    checked={at !== null}
                    disabled={!canEdit || saving !== null}
                    onChange={(e) => save(f.key, e.target.checked)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{f.label}</span>
                    {f.hint && <span className="text-ink-muted"> · {f.hint}</span>}
                  </span>
                  {at && <span className="whitespace-nowrap text-[13px] text-ink-subtle">{day(at)}</span>}
                </label>
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-labelledby={`${journeyId}-assiduity`}>
        <h3 id={`${journeyId}-assiduity`} className="mb-2 text-sm font-semibold text-ink">
          Assiduité
        </h3>
        <label className="flex min-h-11 items-start gap-3 text-[15px] text-ink-muted">
          <Checkbox
            className="mt-0.5"
            checked={data.assiduous}
            disabled={!canEdit || saving !== null}
            onChange={(e) => save("assiduous", e.target.checked)}
          />
          <span>
            <strong className="text-ink">Assidu</strong> — vient régulièrement, on le voit au culte ou aux activités de
            l&apos;église
            {data.assiduous && data.assiduousAt && (
              <span className="block text-[13px] text-ink-subtle">Depuis le {day(data.assiduousAt)}</span>
            )}
          </span>
        </label>
      </section>
    </div>
  );
}
