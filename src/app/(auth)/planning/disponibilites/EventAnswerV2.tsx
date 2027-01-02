"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Repeat, X, type LucideIcon } from "lucide-react";
import DateTile from "@/components/DateTile";
import type { Answer, AnswerInput, EventRow } from "./AvailabilityClient";

const CHOICES: readonly { value: Answer; label: string; icon: LucideIcon; active: string }[] = [
  { value: "AVAILABLE", label: "Je peux", icon: Check, active: "border-transparent bg-success-soft text-success" },
  { value: "IF_NEEDED", label: "Si besoin", icon: Repeat, active: "border-transparent bg-warning-soft text-warning" },
  { value: "UNAVAILABLE", label: "Je ne peux pas", icon: X, active: "border-transparent bg-danger-soft text-danger" },
];

const TZ = "Europe/Paris";
const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const due = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });

function Choices({ name, value, disabled, onChange }: { readonly name: string; readonly value: Answer | null; readonly disabled: boolean; readonly onChange: (a: Answer) => void }) {
  return (
    <div role="group" aria-label={name} className="grid grid-cols-[1fr_1fr_1.35fr] gap-2">
      {CHOICES.map(({ value: v, label, icon: Icon, active }) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          disabled={disabled}
          onClick={() => value !== v && onChange(v)}
          className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-control border px-1.5 text-sm font-semibold transition-colors duration-120
            focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-wait ${
              value === v ? active : "border-control-line bg-surface text-ink hover:bg-surface-sunken"
            }`}
        >
          {value === v && <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.25} />}
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * Une date, interface 2.0 (spec 108) : un appui enregistre. La réponse vaut pour toutes ses équipes ;
 * « Répondre équipe par équipe » reste possible à qui sert à plusieurs endroits.
 */
export default function EventAnswerV2({
  event,
  highlighted,
  saving,
  onAnswer,
}: {
  readonly event: EventRow;
  readonly highlighted: boolean;
  readonly saving: boolean;
  readonly onAnswer: (answer: AnswerInput) => void;
}) {
  const ref = useRef<HTMLLIElement>(null);
  const multi = event.departments.length > 1;
  const first = event.departments[0]?.answer ?? null;
  const same = event.departments.every((d) => d.answer === first);
  const [split, setSplit] = useState(multi && !same);
  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlighted]);

  const date = new Date(event.date);
  const waiting = event.departments.some((d) => d.state === "NO_RESPONSE");
  const overdue = event.departments.some((d) => d.overdue);
  const onLeave = event.departments.some((d) => d.source === "period" && d.state === "UNAVAILABLE");
  const planned = (event.plannedIn ?? []).map((p) => p.departmentName);
  const meta = [time.format(date).replace(":", "h"), event.departments.map((d) => d.name).join(", ")].filter(Boolean).join(" · ");

  let note: string | null = null;
  if (planned.length > 0) note = `Vous servez ce jour-là : ${planned.join(", ")}`;
  else if (onLeave) note = "Période d'absence déclarée";
  else if (waiting && overdue) note = "Réponse en retard";
  else if (waiting && event.dueAt) note = `Réponse attendue avant ${due.format(new Date(event.dueAt))}`;
  else if (event.departments.some((d) => d.enteredByThirdParty)) note = "Réponse saisie par un responsable";

  return (
    <li ref={ref} id={`event-${event.id}`} className={`flex flex-col gap-3 border-t border-line p-4 first:border-t-0 ${highlighted ? "bg-brand-soft" : ""}`}>
      <div className="flex items-center gap-3">
        <DateTile date={date} timeZone={TZ} />
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold leading-[22px] text-ink">{event.title}</h3>
          <p className="text-[13px] leading-[18px] text-ink-muted">{meta}</p>
          {note && <p className={`text-[13px] font-semibold leading-[18px] ${waiting && overdue ? "text-warning" : "text-ink"}`}>{note}</p>}
        </div>
      </div>
      {split ? (
        event.departments.map((d) => (
          <div key={d.departmentId} className="flex flex-col gap-1.5">
            <p className="text-sm font-semibold text-ink">{d.name}</p>
            <Choices
              name={`${event.title}, ${d.name}`}
              value={d.answer}
              disabled={saving}
              onChange={(answer) => onAnswer({ answer, departmentIds: [d.departmentId] })}
            />
          </div>
        ))
      ) : (
        <Choices name={event.title} value={same ? first : null} disabled={saving} onChange={(answer) => onAnswer({ answer })} />
      )}
      {multi && (
        <button
          type="button"
          onClick={() => setSplit((v) => !v)}
          className="min-h-11 cursor-pointer self-start text-sm font-semibold text-brand-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {split ? "Même réponse partout" : "Répondre équipe par équipe"}
        </button>
      )}
    </li>
  );
}
