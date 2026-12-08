"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Minus, Plus, UserPlus } from "lucide-react";
import { Alert, EmptyState, PageHeader, SegmentedControl, StatusChip, buttonClasses, useToast } from "@/components/ui";
import QrSvg from "@/components/ticketing/QrSvg";
import { paths } from "@/lib/paths";

const COUNT_FIELDS = [
  { key: "hommes", label: "Nouveaux arrivants (H)" },
  { key: "femmes", label: "Nouveaux arrivants (F)" },
  { key: "passage", label: "De passage" },
  { key: "convertis", label: "Nouveaux convertis" },
  { key: "voeux", label: "Renouvellement de vœux" },
] as const;
type CountKey = (typeof COUNT_FIELDS)[number]["key"];

interface FormRow {
  kind: "request" | "draft";
  id: string;
  name: string | null;
  newcomer: boolean;
  convert: boolean;
  step: number | null;
  at: string;
}

interface Board {
  events: { id: string; title: string; date: string }[];
  eventId: string | null;
  counts: Record<CountKey, number | null> | null;
  canCount: boolean;
  forms: FormRow[];
}

/** Événement choisi plus tôt dans la journée sur cet appareil, s'il est toujours proposé. */
function storedEventId(initial: Board): string | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = JSON.parse(localStorage.getItem("koinonia-welcome-event") ?? "null") as { id: string; day: string } | null;
    return stored?.day === new Date().toDateString() && initial.events.some((e) => e.id === stored.id) ? stored.id : null;
  } catch {
    return null;
  }
}

const time = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

export default function WelcomeBoard({
  churchId,
  initial,
  formUrl,
  formQr,
  canConvert,
}: {
  readonly churchId: string;
  readonly initial: Board;
  readonly formUrl: string | null;
  readonly formQr: { size: number; path: string } | null;
  readonly canConvert: boolean;
}) {
  const [board, setBoard] = useState(initial);
  const [eventId, setEventId] = useState<string | null>(() => storedEventId(initial) ?? initial.eventId);
  const [saved, setSaved] = useState<string | null>(null);
  const editing = useRef(false);
  const toast = useToast();

  const load = useCallback(async (id: string | null) => {
    try {
      const qs = new URLSearchParams({ churchId, ...(id ? { eventId: id } : {}) });
      const res = await fetch(`/api/integration/welcome?${qs}`);
      if (res.ok && !editing.current) setBoard(await res.json());
    } catch {
      /* hors ligne */
    }
  }, [churchId]);

  const refresh = useCallback(async () => {
    if (editing.current) return;
    try {
      const qs = new URLSearchParams({ churchId, ...(eventId ? { eventId } : {}) });
      const res = await fetch(`/api/integration/welcome?${qs}`);
      if (res.ok && !editing.current) setBoard(await res.json());
    } catch {
      /* hors ligne : on réessaie au prochain tour */
    }
  }, [churchId, eventId]);

  useEffect(() => {
    // Événement retenu sur cet appareil différent du choix par défaut : charger son comptage.
    if (eventId && eventId !== initial.eventId) void load(eventId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule fois au montage
  }, []);

  useEffect(() => {
    // Mise à jour en direct : formulaires du jour et comptage saisi sur un autre téléphone.
    const timer = setInterval(refresh, 15_000);
    return () => clearInterval(timer);
  }, [refresh]);


  async function save(key: CountKey, value: number | null) {
    if (!eventId) return;
    setBoard((b) => (b.counts ? { ...b, counts: { ...b.counts, [key]: value } } : b));
    try {
      const res = await fetch("/api/integration/welcome/count", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, key, value }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? "Enregistrement impossible");
      setBoard((b) => ({ ...b, counts: json }));
      setSaved("Enregistré · envoyé au compte rendu");
      setTimeout(() => setSaved(null), 1800);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Enregistrement impossible");
    }
  }

  const counts = board.counts;
  const counted = (counts?.hommes ?? 0) + (counts?.femmes ?? 0);
  const newcomerForms = board.forms.filter((f) => f.kind === "request" && f.newcomer).length;
  const selected = board.events.find((e) => e.id === eventId);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageHeader title="Accueil du dimanche" description="Comptage du compte rendu, liens à montrer et formulaires du jour." />

      {board.events.length === 0 ? (
        <Alert tone="info">Aucun événement aujourd&apos;hui n&apos;attend de compte rendu : rien à compter.</Alert>
      ) : (
        <>
          {board.events.length > 1 && (
            <SegmentedControl
              label="Événement"
              value={eventId ?? ""}
              onChange={(id) => {
                setEventId(id);
                void load(id);
                try {
                  localStorage.setItem("koinonia-welcome-event", JSON.stringify({ id, day: new Date().toDateString() }));
                } catch {
                  /* stockage indisponible */
                }
              }}
              options={board.events.map((e) => ({ value: e.id, label: `${e.title} · ${time(e.date)}` }))}
            />
          )}
          <section className="rounded-card border border-line bg-surface p-4 shadow-card">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-[15px] font-semibold text-ink">Comptage du compte rendu</h2>
              {saved ? <span className="text-[13px] font-semibold text-success">{saved}</span> : selected && <StatusChip tone="info">{selected.title}</StatusChip>}
            </div>
            {!board.canCount && <p className="mb-2 text-[13px] text-ink-muted">Lecture seule : le comptage revient à l&apos;équipe d&apos;intégration.</p>}
            <ul className="divide-y divide-line">
              {COUNT_FIELDS.map((f) => {
                const value = counts?.[f.key] ?? null;
                return (
                  <li key={f.key} className="flex items-center justify-between gap-3 py-2">
                    <label htmlFor={`count-${f.key}`} className="min-w-0 text-[15px] text-ink">{f.label}</label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Retirer un — ${f.label}`}
                        disabled={!board.canCount || !value}
                        onClick={() => save(f.key, Math.max(0, (value ?? 0) - 1))}
                        className={`${buttonClasses("secondary", "md")} w-11 px-0`}
                      >
                        <Minus aria-hidden="true" className="size-4" />
                      </button>
                      <input
                        id={`count-${f.key}`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        disabled={!board.canCount}
                        value={value ?? ""}
                        onFocus={() => (editing.current = true)}
                        onChange={(e) => setBoard((b) => (b.counts ? { ...b, counts: { ...b.counts, [f.key]: e.target.value === "" ? null : Math.max(0, Math.round(Number(e.target.value))) } } : b))}
                        onBlur={(e) => {
                          editing.current = false;
                          void save(f.key, e.target.value === "" ? null : Math.max(0, Math.round(Number(e.target.value))));
                        }}
                        className="h-11 w-16 rounded-control border border-control-line bg-surface text-center font-display text-lg font-bold tabular-nums text-ink focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-60"
                      />
                      <button
                        type="button"
                        aria-label={`Ajouter un — ${f.label}`}
                        disabled={!board.canCount}
                        onClick={() => save(f.key, (value ?? 0) + 1)}
                        className={`${buttonClasses("secondary", "md")} w-11 px-0`}
                      >
                        <Plus aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}

      <section className="rounded-card border border-line bg-surface p-4 shadow-card">
        <h2 className="mb-3 font-display text-[15px] font-semibold text-ink">Liens rapides</h2>
        <div className="flex items-center gap-4">
          {formQr && (
            // eslint-disable-next-line no-restricted-syntax -- le QR reste sur fond blanc pour être lu
            <div className="shrink-0 rounded-control border border-line bg-white p-1.5">
              <QrSvg qr={formQr} label="QR code du formulaire nouvel arrivant" className="size-24" />
            </div>
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {formUrl && (
              <a href={formUrl} target="_blank" rel="noopener noreferrer" className={buttonClasses("primary", "md")}>
                Formulaire nouvel arrivant
              </a>
            )}
            {canConvert && (
              <Link href={paths.integration.convertNew()} className={buttonClasses("secondary", "md")}>
                <UserPlus aria-hidden="true" className="size-4" />
                Nouveau converti (MSDP)
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-card border border-line bg-surface p-4 shadow-card">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h2 className="font-display text-[15px] font-semibold text-ink">Formulaires du jour</h2>
          <StatusChip>{board.forms.length}</StatusChip>
        </div>
        <p className="mb-2 text-[13px] text-ink-muted">
          Seulement les personnes qui ont accepté de remplir le formulaire, envoyé ou non.
          {counts && ` Le comptage reste la référence : ${counted} arrivant${counted > 1 ? "s" : ""} compté${counted > 1 ? "s" : ""} pour ${newcomerForms} formulaire${newcomerForms > 1 ? "s" : ""} d'arrivant.`}
        </p>
        {board.forms.length === 0 ? (
          <EmptyState size="sm" title="Aucun formulaire aujourd'hui" />
        ) : (
          <ul className="divide-y divide-line">
            {board.forms.map((f) => (
              <li key={`${f.kind}-${f.id}`} className="flex min-h-11 items-center justify-between gap-3 py-2">
                {f.kind === "request" ? (
                  <Link href={paths.integration.request(f.id)} className="min-w-0 truncate font-semibold text-ink hover:text-brand-text">
                    {f.name}
                  </Link>
                ) : (
                  <span className="text-ink-subtle">Anonyme</span>
                )}
                <span className="flex shrink-0 flex-wrap justify-end gap-1">
                  {f.kind === "draft" ? (
                    <StatusChip>Non envoyé · arrêt à l&apos;étape {f.step}</StatusChip>
                  ) : (
                    <>
                      {f.newcomer && <StatusChip tone="info">Arrivant</StatusChip>}
                      {f.convert && <StatusChip tone="brand">Converti</StatusChip>}
                    </>
                  )}
                  <span className="self-center text-[13px] text-ink-subtle tabular-nums">{time(f.at)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
