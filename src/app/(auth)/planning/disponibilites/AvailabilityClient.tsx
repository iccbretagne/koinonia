"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import AvailabilityTabs from "@/components/AvailabilityTabs";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Tabs, { TabPanel } from "@/components/ui/Tabs";
import Alert from "@/components/ui/Alert";
import PageHeader from "@/components/ui/PageHeader";
import { buttonClasses } from "@/components/ui/button-classes";
import ConfirmModal from "@/components/ui/ConfirmModal";
import StatusChip from "@/components/ui/StatusChip";
import { useToast } from "@/components/ui/Toast";
import { memberSelectOptions } from "./member-options";
import UnavailabilityPeriodForm, {
  type BackupOption,
  type EditablePeriod,
  type MemberRef,
  withdrawalSummary,
} from "@/components/UnavailabilityPeriodForm";
import MyPeriods from "./MyPeriods";
import { paths } from "@/lib/paths";
import { useUx } from "@/components/v2/UxContext";
import EventAnswerV2 from "./EventAnswerV2";

export type Answer = "AVAILABLE" | "IF_NEEDED" | "UNAVAILABLE";
type State = Answer | "NO_RESPONSE" | "NOT_ASKED";

interface DeptState {
  departmentId: string;
  name: string;
  state: State;
  overdue: boolean;
  source: "response" | "period" | "asked" | "none";
  answer: Answer | null;
  enteredByThirdParty: boolean;
}

export interface EventRow {
  id: string;
  title: string;
  date: string;
  dueAt: string | null;
  departments: DeptState[];
  /** Services où le STAR est planifié ; « Pas disponible » avant l'échéance vaut désistement (spec 061). */
  plannedIn?: { departmentId: string; departmentName: string; withdrawable: boolean }[];
}

export type AnswerInput = { answer: Answer; departmentIds?: string[] };

/** Services planifiés qu'une réponse « Pas disponible » ferait quitter (désistement). */
function withdrawnBy(event: EventRow, answers: AnswerInput[]) {
  const planned = (event.plannedIn ?? []).filter((p) => p.withdrawable);
  return planned.filter((p) =>
    answers.some((a) => a.answer === "UNAVAILABLE" && (!a.departmentIds || a.departmentIds.includes(p.departmentId)))
  );
}

interface MonthRow {
  month: string;
  open: boolean;
  closesAt: string | null;
}

interface Payload {
  memberId: string;
  isSelf: boolean;
  months: MonthRow[];
  events: EventRow[];
}

const ANSWERS: { value: Answer; label: string; active: string }[] = [
  { value: "AVAILABLE", label: "Disponible", active: "bg-success text-on-brand border-success" },
  { value: "IF_NEEDED", label: "Si besoin", active: "bg-warning text-on-brand border-warning" },
  { value: "UNAVAILABLE", label: "Pas disponible", active: "bg-danger text-on-brand border-danger" },
];

const dateFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const shortFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });

/** Enregistrement de toutes les dates du mois à la fois. */
const ALL_EVENTS = "*";

/** Au-delà de ce nombre de STAR, « Répondre pour… » propose une recherche par nom. */
const MEMBER_SEARCH_THRESHOLD = 8;

function plural(count: number, singular: string, pluralForm: string) {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}

function monthLabel(key: string): string {
  const label = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}-01T00:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function Segmented({
  name,
  value,
  onChange,
}: {
  readonly name: string;
  readonly value: Answer | null;
  readonly onChange: (a: Answer) => void;
}) {
  return (
    <div role="radiogroup" aria-label={name} className="grid grid-cols-3 gap-2">
      {ANSWERS.map((a) => (
        <button
          key={a.value}
          type="button"
          role="radio"
          aria-checked={value === a.value}
          onClick={() => onChange(a.value)}
          className={`min-h-11 rounded-control border px-2 text-sm font-medium transition-colors ${
            value === a.value ? a.active : "border-control-line bg-surface text-ink-muted hover:border-brand"
          }`}
        >
          {a.label}
        </button>
      ))}
    </div>
  );
}

function StateChip({ d, dueAt }: { readonly d: DeptState; readonly dueAt: string | null }) {
  if (d.state === "AVAILABLE") return <StatusChip tone="success">Disponible</StatusChip>;
  if (d.state === "IF_NEEDED") return <StatusChip tone="warning">Si besoin</StatusChip>;
  if (d.state === "UNAVAILABLE") {
    return <StatusChip tone="danger">{d.source === "period" ? "Pas disponible (période)" : "Pas disponible"}</StatusChip>;
  }
  if (d.state === "NO_RESPONSE") {
    const dueSuffix = dueAt ? ` · avant le ${shortFmt.format(new Date(dueAt))}` : "";
    const noResponseLabel = d.overdue ? "Sans réponse — en retard" : `Sans réponse${dueSuffix}`;
    // Le rouge est réservé à « Pas disponible » : le retard reste neutre, porté par le libellé.
    return <StatusChip tone="neutral">{noResponseLabel}</StatusChip>;
  }
  return <StatusChip tone="neutral">Non demandée</StatusChip>;
}

interface CardProps {
  readonly event: EventRow;
  readonly highlighted: boolean;
  readonly saving: boolean;
  readonly onSave: (event: EventRow, answers: { answer: Answer; departmentIds?: string[] }[]) => void;
}

function EventCard({ event, highlighted, saving, onSave }: CardProps) {
  const multi = event.departments.length >= 2;
  const initial = useMemo(() => {
    const map: Record<string, Answer | null> = {};
    for (const d of event.departments) map[d.departmentId] = d.answer;
    return map;
  }, [event.departments]);

  const [perDept, setPerDept] = useState(false);
  const [draft, setDraft] = useState<Record<string, Answer | null>>(initial);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlighted]);

  const values = event.departments.map((d) => draft[d.departmentId]);
  const uniform = values.every((v) => v === values[0]) ? values[0] : null;
  const dirty = event.departments.some((d) => draft[d.departmentId] !== d.answer);

  function setAll(a: Answer) {
    const next: Record<string, Answer | null> = {};
    for (const d of event.departments) next[d.departmentId] = a;
    setDraft(next);
  }

  function save() {
    if (!perDept || !multi) {
      if (uniform) onSave(event, [{ answer: uniform }]);
      return;
    }
    const byAnswer = new Map<Answer, string[]>();
    for (const d of event.departments) {
      const a = draft[d.departmentId];
      if (a) byAnswer.set(a, [...(byAnswer.get(a) ?? []), d.departmentId]);
    }
    onSave(event, Array.from(byAnswer.entries()).map(([answer, departmentIds]) => ({ answer, departmentIds })));
  }

  const thirdParty = event.departments.some((d) => d.enteredByThirdParty);
  const canSave = dirty && (perDept && multi ? values.some((v) => v !== null) : uniform !== null) && !saving;

  return (
    <div
      ref={ref}
      id={`event-${event.id}`}
      className={`rounded-card border bg-surface p-4 space-y-3 ${highlighted ? "border-brand ring-2 ring-focus" : "border-line"}`}
    >
      <div>
        <h3 className="break-words text-[15px] font-semibold leading-[22px] text-ink">{event.title}</h3>
        <p className="text-sm text-ink-muted first-letter:uppercase">{dateFmt.format(new Date(event.date))}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {event.departments.map((d) => (
          <span key={d.departmentId} className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
            {multi && <span>{d.name} :</span>}
            <StateChip d={d} dueAt={event.dueAt} />
          </span>
        ))}
      </div>

      {perDept && multi ? (
        <div className="space-y-3">
          {event.departments.map((d) => (
            <div key={d.departmentId} className="space-y-1">
              <p className="text-sm font-medium text-ink">{d.name}</p>
              <Segmented
                name={`${event.title} — ${d.name}`}
                value={draft[d.departmentId] ?? null}
                onChange={(a) => setDraft((prev) => ({ ...prev, [d.departmentId]: a }))}
              />
            </div>
          ))}
        </div>
      ) : (
        <Segmented name={event.title} value={uniform} onChange={setAll} />
      )}

      {multi && (
        <Button variant="ghost" onClick={() => setPerDept((v) => !v)} className="-ml-4">
          {perDept ? "Même réponse pour tous mes départements" : "Préciser par département"}
        </Button>
      )}

      {thirdParty && <p className="text-xs text-ink-subtle">Réponse saisie par un responsable.</p>}

      <div className="flex justify-end">
        <Button onClick={save} disabled={!canSave}>
          {saving ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </div>
  );
}

interface Props {
  readonly churchId: string;
  readonly selfMembers: MemberRef[];
  readonly manageableMembers: MemberRef[];
  readonly canDesignateBackup: boolean;
  readonly backupOptions: BackupOption[];
  readonly canSettings: boolean;
  readonly canViewOverview: boolean;
  readonly initialMonth: string | null;
  readonly focusEventId: string | null;
  readonly initialMemberId: string | null;
  /** `?declarer=1` : ouvre le formulaire d'indisponibilité à l'arrivée. */
  readonly initialDeclare?: boolean;
}

export default function AvailabilityClient({
  churchId,
  selfMembers,
  manageableMembers,
  canDesignateBackup,
  backupOptions,
  canSettings,
  canViewOverview,
  initialMonth,
  focusEventId,
  initialMemberId,
  initialDeclare = false,
}: Props) {
  const toast = useToast();
  const { v2 } = useUx();
  const [memberId, setMemberId] = useState(initialMemberId ?? selfMembers[0]?.id ?? "");
  const [now] = useState(Date.now);
  const [month, setMonth] = useState<string | null>(initialMonth);
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [periodOpen, setPeriodOpen] = useState(initialDeclare && selfMembers.length > 0);
  const [editingPeriod, setEditingPeriod] = useState<EditablePeriod | null>(null);
  const [periodsKey, setPeriodsKey] = useState(0);
  const [pendingSave, setPendingSave] = useState<{ event: EventRow; answers: AnswerInput[] } | null>(null);
  const focusedRef = useRef(false);

  const isSelf = !memberId || selfMembers.some((m) => m.id === memberId);
  const allMembers = [...selfMembers, ...manageableMembers];
  const currentMember = allMembers.find((m) => m.id === memberId);
  const [memberQuery, setMemberQuery] = useState("");
  const memberOptions = useMemo(
    () => memberSelectOptions(manageableMembers, memberQuery, isSelf ? null : memberId),
    [manageableMembers, memberQuery, isSelf, memberId],
  );

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ churchId });
        if (month) params.set("month", month);
        if (memberId) params.set("memberId", memberId);
        const res = await fetch(`/api/availability?${params.toString()}`);
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error ?? "Erreur lors du chargement");
        setData(json);
        if (!month && json.months?.length) setMonth(json.months[0].month.slice(0, 7));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Erreur lors du chargement");
      } finally {
        setLoading(false);
      }
    },
    [churchId, month, memberId]
  );

  useEffect(() => {
    if (selfMembers.length === 0 && manageableMembers.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement des données au montage et au changement de dépendance
      setLoading(false);
      return;
    }
    void load();
  }, [load, selfMembers.length, manageableMembers.length]);

  // Quand un lien profond cible un événement d'un autre mois, on bascule sur son mois.
  useEffect(() => {
    if (!focusEventId || focusedRef.current || !data) return;
    if (data.events.some((e) => e.id === focusEventId)) focusedRef.current = true;
  }, [focusEventId, data]);

  /** Avertit avant un « Pas disponible » qui désisterait le STAR d'un service planifié (spec 061). */
  function requestSave(event: EventRow, answers: AnswerInput[]) {
    if (withdrawnBy(event, answers).length > 0) setPendingSave({ event, answers });
    else void save(event, answers);
  }

  /** Interface 2.0 : « Je peux » d'un coup pour toutes les dates du mois encore sans réponse. */
  function answerAll(list: readonly EventRow[]) {
    void send(ALL_EVENTS, list.map((e) => ({ eventId: e.id, answer: "AVAILABLE" as const })));
  }

  function save(event: EventRow, answers: AnswerInput[]) {
    return send(event.id, answers.map((a) => ({ eventId: event.id, ...a })));
  }

  async function send(id: string, answers: (AnswerInput & { eventId: string })[]) {
    setSavingId(id);
    try {
      const res = await fetch("/api/availability", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          churchId,
          ...(memberId && !isSelf ? { memberId } : {}),
          answers,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Erreur lors de l'enregistrement");
      toast.success("Disponibilité enregistrée");
      if (json.withdrawals > 0) toast.info("Désistement enregistré : votre responsable est prévenu pour vous remplacer.");
      if (json.alerts > 0) toast.info("La date limite de planification est passée : contactez directement votre responsable.");
      await load(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur lors de l'enregistrement");
    } finally {
      setSavingId(null);
    }
  }

  if (selfMembers.length === 0 && manageableMembers.length === 0) {
    return (
      <div className="flex max-w-xl flex-col gap-6">
        <PageHeader title="Mes disponibilités" />
        <Alert
          tone="info"
          action={
            <Link href={paths.profile()} className={buttonClasses("secondary", "sm")}>
              Ouvrir mon profil
            </Link>
          }
        >
          Votre compte n&apos;est lié à aucune fiche STAR. Liez-le depuis votre profil pour indiquer vos disponibilités.
        </Alert>
      </div>
    );
  }

  const months = data?.months ?? [];
  const current = months.find((m) => m.month.slice(0, 7) === month);
  const events = data?.events ?? [];

  let eventsContent: ReactNode;
  if (loading) {
    eventsContent = <p className="text-sm text-ink-muted">Chargement…</p>;
  } else if (events.length === 0) {
    eventsContent = (
      <p className="text-sm text-ink-muted">Aucun événement à venir pour {month ? monthLabel(month) : "ce mois"} dans vos départements.</p>
    );
  } else if (v2) {
    const waiting = events.filter((e) => e.departments.every((d) => d.state === "NO_RESPONSE" || d.state === "NOT_ASKED"));
    eventsContent = (
      <div className="flex flex-col gap-3">
        {waiting.length > 1 && (
          <Button variant="secondary" onClick={() => answerAll(waiting)} disabled={savingId !== null}>
            Je peux pour les {waiting.length} dates sans réponse
          </Button>
        )}
        <ul className="overflow-hidden rounded-card border border-line bg-surface">
          {events.map((e) => (
            <EventAnswerV2
              key={e.id}
              event={e}
              highlighted={focusEventId === e.id}
              saving={savingId === e.id || savingId === ALL_EVENTS}
              onAnswer={(answer) => requestSave(e, [answer])}
            />
          ))}
        </ul>
      </div>
    );
  } else {
    eventsContent = (
      <div className="space-y-4">
        {events.map((e) => (
          <EventCard
            key={`${e.id}:${e.departments.map((d) => d.answer ?? "-").join("")}`}
            event={e}
            highlighted={focusEventId === e.id}
            saving={savingId === e.id}
            onSave={requestSave}
          />
        ))}
      </div>
    );
  }

  const memberPicker = (
    <div className="space-y-3">
      {manageableMembers.length > MEMBER_SEARCH_THRESHOLD && (
        <Input
          type="search"
          label="Rechercher un STAR"
          placeholder="Prénom ou nom"
          value={memberQuery}
          onChange={(e) => setMemberQuery(e.target.value)}
          hint={memberQuery.trim() ? `${plural(memberOptions.length, "STAR trouvé", "STAR trouvés")}` : undefined}
          autoComplete="off"
        />
      )}
      <Select
        label="Répondre pour…"
        value={isSelf ? "" : memberId}
        onChange={(e) => setMemberId(e.target.value || (selfMembers[0]?.id ?? ""))}
        placeholder={selfMembers.length > 0 ? "Moi-même" : "Choisir un STAR"}
        options={memberOptions}
      />
    </div>
  );
  const selfTitle = v2 ? "Dire si je suis là" : "Mes disponibilités";

  return (
    <div className={`max-w-2xl ${v2 ? "space-y-5" : "space-y-6"}`}>
      <AvailabilityTabs self={selfMembers.length > 0} team={canViewOverview} collections={canSettings} />
      <PageHeader
        title={isSelf ? selfTitle : `Disponibilités de ${currentMember?.firstName} ${currentMember?.lastName}`}
        description={
          v2
            ? "Un appui par date, c'est enregistré. Vos responsables font le planning avec vos réponses."
            : "Indiquez si vous pouvez servir. Votre responsable construit le planning à partir de vos réponses."
        }
      />

      {manageableMembers.length > 0 &&
        (v2 ? (
          <details open={!isSelf || selfMembers.length === 0} className="rounded-card border border-line bg-surface px-4">
            <summary className="flex min-h-12 cursor-pointer items-center text-[15px] font-semibold text-brand-text focus-visible:outline-2 focus-visible:outline-focus">
              Répondre pour quelqu&apos;un de mon équipe
            </summary>
            <div className="pb-4">{memberPicker}</div>
          </details>
        ) : (
          memberPicker
        ))}

      {months.length > (v2 ? 1 : 0) && (
        <Tabs
          ariaLabel="Mois"
          idBase="availability-month"
          value={month ?? ""}
          onChange={setMonth}
          tabs={months.map((m) => ({ value: m.month.slice(0, 7), label: monthLabel(m.month.slice(0, 7)) }))}
        />
      )}

      {current?.closesAt && (
        <p className="text-sm text-ink-muted">
          {new Date(current.closesAt).getTime() > now
            ? `Réponses attendues avant le ${shortFmt.format(new Date(current.closesAt))}.`
            : "La date de réponse est passée : répondez au plus vite."}
        </p>
      )}

      {error && <Alert tone="danger">{error}</Alert>}

      <div className="flex">
        <Button variant="secondary" onClick={() => setPeriodOpen(true)} className={v2 ? "max-sm:w-full" : ""}>
          {v2 ? "Je serai absent plusieurs jours" : "Pas disponible du … au …"}
        </Button>
      </div>

      {isSelf && memberId && (
        <MyPeriods
          churchId={churchId}
          memberId={memberId}
          refreshKey={periodsKey}
          onEdit={(period) => {
            setEditingPeriod(period);
            setPeriodOpen(true);
          }}
          onChanged={() => void load(true)}
        />
      )}

      {months.length > (v2 ? 1 : 0) ? (
        <TabPanel idBase="availability-month" value={month ?? ""}>
          {eventsContent}
        </TabPanel>
      ) : (
        eventsContent
      )}

      <ConfirmModal
        open={pendingSave !== null}
        title="Ton responsable va devoir te remplacer"
        message={
          pendingSave
            ? `Tu es planifié(e) le ${shortFmt.format(new Date(pendingSave.event.date))} (${withdrawnBy(pendingSave.event, pendingSave.answers)
                .map((p) => p.departmentName)
                .join(", ")}) : répondre « Pas disponible » te retire de ce service, et ton responsable est prévenu tout de suite.`
            : ""
        }
        confirmLabel="Me désister"
        confirming={pendingSave !== null && savingId === pendingSave.event.id}
        onConfirm={async () => {
          if (!pendingSave) return;
          await save(pendingSave.event, pendingSave.answers);
          setPendingSave(null);
        }}
        onCancel={() => setPendingSave(null)}
      />

      <UnavailabilityPeriodForm
        open={periodOpen}
        onClose={() => {
          setPeriodOpen(false);
          setEditingPeriod(null);
        }}
        onSaved={(result) => {
          const summary = withdrawalSummary(result);
          toast.success(summary ? `Indisponibilité enregistrée · ${summary}` : "Indisponibilité enregistrée");
          setPeriodsKey((k) => k + 1);
          void load(true);
        }}
        editing={editingPeriod}
        churchId={churchId}
        mode={isSelf ? "self" : "manage"}
        selfMembers={selfMembers}
        manageableMembers={manageableMembers}
        canDesignateBackup={canDesignateBackup}
        backupOptions={backupOptions}
        initialMemberId={memberId || undefined}
      />
    </div>
  );
}
