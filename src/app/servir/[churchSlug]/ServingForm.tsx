"use client";

import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type SubmitEvent, type ReactNode } from "react";
import Link from "next/link";
import { CalendarClock, CircleCheck } from "lucide-react";
import TurnstileWidget from "@/components/TurnstileWidget";
import InterviewManager from "@/components/serving/InterviewManager";
import { Alert, Button, Input, Select, Textarea, buttonClasses, fieldLabelClasses } from "@/components/ui";
import Checkbox from "@/components/ui/Checkbox";
import {
  CONSENT_LABEL,
  FORM_CHANGED,
  PHOTO_MAX_BYTES,
  allQuestions,
  mergeAnswersOnChange,
  type ServingFormDefinition,
  type ServingQuestion,
} from "@/modules/serving/schemas";
import { visibleQuestionIds } from "@/lib/form-engine/conditions";
import { choiceChipClasses } from "@/components/ui/RadioGroup";
import FileInput from "@/components/ui/FileInput";

/**
 * Fiche de candidature au service (spec 077), rendue à partir du formulaire de l'église
 * (spec 103). Le formulaire par défaut reproduit à l'identique la fiche proposée par Jenny : mêmes
 * sections, mêmes champs, mêmes pastilles. Sert aussi d'aperçu dans l'écran de construction.
 */

type Answers = Record<string, unknown>;

export type PublicServingForm = { readonly ref: string; readonly definition: ServingFormDefinition };

const YES_NO = [
  { value: "true", label: "Oui" },
  { value: "false", label: "Non" },
];

function Card({ title, intro, children }: { readonly title: string; readonly intro?: string; readonly children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-display text-[17px] font-semibold text-ink">{title}</h2>
      {intro && <p className="whitespace-pre-line text-sm text-ink-muted">{intro}</p>}
      {children}
    </section>
  );
}

function Legend({ q }: { readonly q: ServingQuestion }) {
  return (
    <legend className={`${fieldLabelClasses} mb-2`}>
      {q.label}
      {q.note && (
        <>
          {" "}
          <span className="font-normal text-ink-muted">({q.note})</span>
        </>
      )}
    </legend>
  );
}

function Pills({
  q,
  name,
  options,
  value,
  onChange,
}: {
  readonly q: ServingQuestion;
  readonly name: string;
  readonly options: readonly { value: string; label: string }[];
  readonly value: string;
  readonly onChange: (v: string) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <Legend q={q} />
      {q.help && <p className="-mt-1 mb-2 text-[13px] text-ink-muted">{q.help}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => (
          <label key={opt.value} className={choiceChipClasses(value === opt.value)}>
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={value === opt.value}
              required={q.required}
              onChange={() => onChange(opt.value)}
              className="sr-only"
            />
            {opt.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Photo d'identité avec aperçu dessiné sur un canvas (aucune adresse dérivée du fichier dans le DOM). */
function PhotoField({ q, id, error, onError }: { readonly q: ServingQuestion; readonly id: string; readonly error?: string; readonly onError: (e?: string) => void }) {
  const [preview, setPreview] = useState<ImageBitmap | null>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = previewRef.current;
    const ctx = canvas?.getContext("2d");
    if (preview && canvas && ctx) {
      const scale = Math.max(canvas.width / preview.width, canvas.height / preview.height);
      const w = preview.width * scale;
      const h = preview.height * scale;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(preview, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    }
    return () => preview?.close();
  }, [preview]);

  function onChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    onError(undefined);
    if (file && file.size > PHOTO_MAX_BYTES) {
      onError("Photo trop lourde (8 Mo maximum).");
      e.target.value = "";
      setPreview(null);
      return;
    }
    setPreview(null);
    // HEIC n'est pas décodable par la plupart des navigateurs : pas d'aperçu, l'envoi reste possible.
    if (file && typeof createImageBitmap === "function") {
      createImageBitmap(file).then(setPreview, () => setPreview(null));
    }
  }

  return (
    <>
      <FileInput
        id={id}
        label={q.label}
        name="photo"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        required
        buttonLabel="Choisir une photo"
        onChange={onChange}
        error={error}
        hint={q.help}
      />
      {preview && (
        <canvas
          ref={previewRef}
          width={256}
          height={320}
          role="img"
          aria-label="Aperçu de la photo"
          className="h-40 w-32 rounded-control border border-line"
        />
      )}
    </>
  );
}

const INPUT_TYPE: Partial<Record<ServingQuestion["type"], string>> = { EMAIL: "email", PHONE: "tel", NUMBER: "number", DATE: "date" };

function Field({
  q,
  uid,
  value,
  onChange,
  photoError,
  onPhotoError,
}: {
  readonly q: ServingQuestion;
  readonly uid: string;
  readonly value: unknown;
  readonly onChange: (v: unknown) => void;
  readonly photoError?: string;
  readonly onPhotoError: (e?: string) => void;
}) {
  const name = `${uid}-${q.key}`;
  const text = typeof value === "string" ? value : value === undefined || value === null ? "" : String(value);
  const label = q.note ? `${q.label} (${q.note})` : q.label;
  const c = q.config ?? {};
  switch (q.type) {
    case "PHOTO":
      return <PhotoField q={q} id={name} error={photoError} onError={onPhotoError} />;
    case "YES_NO":
      return (
        <Pills
          q={q}
          name={name}
          options={YES_NO}
          value={typeof value === "boolean" ? String(value) : ""}
          onChange={(v) => onChange(v === "true")}
        />
      );
    case "SINGLE_CHOICE":
      return <Pills q={q} name={name} options={(q.choices ?? []).map((ch) => ({ value: ch.key, label: ch.label }))} value={text} onChange={onChange} />;
    case "DROPDOWN":
      return (
        <Select
          label={label}
          value={text}
          required={q.required}
          placeholder="Choisir…"
          hint={q.help}
          options={(q.choices ?? []).map((ch) => ({ value: ch.key, label: ch.label }))}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "MULTIPLE_CHOICE": {
      const selected = Array.isArray(value) ? (value as string[]) : [];
      return (
        <fieldset className="min-w-0">
          <Legend q={q} />
          {q.help && <p className="-mt-1 mb-2 text-[13px] text-ink-muted">{q.help}</p>}
          <div className="flex flex-wrap gap-2">
            {(q.choices ?? []).map((ch) => {
              const checked = selected.includes(ch.key);
              return (
                <label key={ch.key} className={choiceChipClasses(checked)}>
                  <input
                    type="checkbox"
                    value={ch.key}
                    checked={checked}
                    onChange={() => onChange(checked ? selected.filter((x) => x !== ch.key) : [...selected, ch.key])}
                    className="sr-only"
                  />
                  {ch.label}
                </label>
              );
            })}
          </div>
        </fieldset>
      );
    }
    case "ADDRESS": {
      const addr = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, string>) : {};
      const set = (part: string, v: string) => onChange({ ...addr, [part]: v });
      const opt = q.required ? "" : " (facultatif)";
      return (
        <fieldset className="flex min-w-0 flex-col gap-4">
          <legend className="sr-only">{q.label}</legend>
          <Input label={`Rue${opt}`} value={addr.street ?? ""} maxLength={200} autoComplete="street-address" onChange={(e) => set("street", e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label={`Ville${opt}`} value={addr.city ?? ""} maxLength={100} autoComplete="address-level2" onChange={(e) => set("city", e.target.value)} />
            <Input
              label={`Code postal${opt}`}
              value={addr.postalCode ?? ""}
              maxLength={20}
              inputMode="numeric"
              autoComplete="postal-code"
              onChange={(e) => set("postalCode", e.target.value)}
            />
          </div>
          <Input label={`Pays${opt}`} value={addr.country ?? ""} maxLength={100} autoComplete="country-name" onChange={(e) => set("country", e.target.value)} />
        </fieldset>
      );
    }
    case "LONG_TEXT":
      return (
        <Textarea
          label={label}
          value={text}
          required={q.required}
          maxLength={c.maxLength ?? 5000}
          hint={q.help}
          placeholder={c.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    default:
      return (
        <Input
          label={label}
          type={INPUT_TYPE[q.type] ?? "text"}
          value={text}
          required={q.required}
          maxLength={q.type === "NUMBER" || q.type === "DATE" ? undefined : (c.maxLength ?? 300)}
          min={q.type === "NUMBER" ? c.min : undefined}
          max={q.type === "NUMBER" ? c.max : undefined}
          inputMode={q.type === "NUMBER" ? "numeric" : undefined}
          autoComplete={c.autoComplete}
          placeholder={c.placeholder}
          hint={q.help}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
}

/** Questions d'une section regroupées : deux demi-largeurs consécutives côte à côte. */
function rows(questions: readonly ServingQuestion[]): ServingQuestion[][] {
  const out: ServingQuestion[][] = [];
  for (const q of questions) {
    const last = out.at(-1);
    if (q.half && last?.length === 1 && last[0].half) last.push(q);
    else out.push([q]);
  }
  return out;
}

interface Props {
  readonly churchSlug: string;
  readonly churchName: string;
  readonly retentionMonths: number;
  readonly turnstileSiteKey: string;
  readonly form: PublicServingForm;
  /** Aperçu de la construction : rien n'est envoyé. */
  readonly preview?: boolean;
}

export function retentionLabel(months: number): string {
  return months % 12 === 0 ? `${months / 12} an${months > 12 ? "s" : ""}` : `${months} mois`;
}

export default function ServingForm({ churchSlug, churchName, retentionMonths, turnstileSiteKey, form: initialForm, preview = false }: Props) {
  const uid = useId();
  const [loadedForm, setForm] = useState(initialForm);
  // L'aperçu suit le brouillon en cours de construction ; la page publique garde la version chargée
  // (ou celle reçue après une mise à jour pendant la saisie).
  const form = preview ? initialForm : loadedForm;
  const [answers, setAnswers] = useState<Answers>({});
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [manageToken, setManageToken] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | undefined>();
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState<string | undefined>();

  const questions = useMemo(() => allQuestions(form.definition), [form.definition]);
  const visible = useMemo(
    () =>
      visibleQuestionIds(
        questions.map((q, position) => ({
          id: q.key,
          position,
          conditionQuestionId: q.condition?.questionKey ?? null,
          conditionValue: q.condition?.value ?? null,
        })),
        answers
      ),
    [questions, answers]
  );

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (preview) return;
    if (!turnstileToken) {
      setGlobalError("Merci de compléter la vérification anti-robots en bas du formulaire.");
      return;
    }
    setSubmitting(true);
    setGlobalError(null);
    try {
      const fd = new FormData();
      const photo = e.currentTarget.querySelector<HTMLInputElement>('input[name="photo"]')?.files?.[0];
      if (photo) fd.set("photo", photo);
      // Seules les questions affichées partent : une question masquée est ignorée par le serveur.
      fd.set("answers", JSON.stringify(Object.fromEntries(Object.entries(answers).filter(([k]) => visible.has(k)))));
      fd.set("formVersion", form.ref);
      fd.set("consent", consent ? "true" : "");
      fd.set("turnstileToken", turnstileToken);
      const website = e.currentTarget.querySelector<HTMLInputElement>('input[name="website"]')?.value ?? "";
      fd.set("website", website);
      const res = await fetch(`/api/serving/public/${encodeURIComponent(churchSlug)}`, { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setManageToken(typeof json.manageToken === "string" ? json.manageToken : null);
        setSuccess(true);
        window.scrollTo({ top: 0 });
        return;
      }
      if (res.status === 409 && json.code === FORM_CHANGED && json.form) {
        // Nouvelle version en ligne : les réponses encore valables sont gardées.
        const next: PublicServingForm = { ref: json.form.ref, definition: json.form.definition };
        setAnswers((prev) => mergeAnswersOnChange(form.definition, next.definition, prev));
        setForm(next);
        setGlobalError(json.error ?? "Le formulaire vient d'être mis à jour : vérifie les nouvelles questions.");
      } else if (json.details?.length) {
        const consentIssue = (json.details as { field: string; message: string }[]).find((d) => d.field === "consent");
        if (consentIssue) setConsentError(consentIssue.message);
        setGlobalError(consentIssue ? "Certaines réponses sont à corriger ci-dessous." : (json.details[0]?.message ?? "Certaines réponses sont à corriger."));
      } else {
        setGlobalError(json.error ?? "Une erreur est survenue. Réessaie dans un instant.");
      }
      // Jeton à usage unique : un nouveau défi est nécessaire pour réessayer.
      setTurnstileReset((n) => n + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setGlobalError("Une erreur réseau est survenue. Réessaie dans un instant.");
      setTurnstileReset((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className="flex flex-col gap-4 rounded-card border border-line bg-surface p-6 text-center shadow-card sm:p-8">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-success-soft text-success">
          <CircleCheck aria-hidden="true" className="size-7" strokeWidth={1.75} />
        </span>
        <h2 className="font-display text-[17px] font-semibold text-ink">Fiche envoyée</h2>
        <p className="text-sm text-ink-muted">
          Ta fiche a bien été reçue. L&apos;équipe Vie des STAR de {churchName} prendra contact avec toi.
        </p>
        {manageToken && (
          <div className="flex flex-col gap-4 border-t border-line pt-4 text-left">
            <InterviewManager token={manageToken} afterSubmit />
            <div className="flex flex-col gap-2">
              <p className="text-[13px] text-ink-muted">Garde ce lien pour retrouver ou changer ton rendez-vous :</p>
              <p className="select-all break-all text-[13px] font-semibold text-ink">
                {typeof window === "undefined" ? `/entretien/${manageToken}` : `${window.location.origin}/entretien/${manageToken}`}
              </p>
              <Link href={`/entretien/${manageToken}`} className={`${buttonClasses("secondary")} self-start`}>
                <CalendarClock aria-hidden="true" className="size-4" strokeWidth={1.75} />
                Gérer mon rendez-vous
              </Link>
            </div>
          </div>
        )}
      </div>
    );
  }

  const consentIntro = form.definition.consent.intro
    .replaceAll("{eglise}", churchName)
    .replaceAll("{conservation}", retentionLabel(retentionMonths));

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {globalError && <Alert tone="danger">{globalError}</Alert>}

      {form.definition.sections.map((section) => {
        const shown = section.questions.filter((q) => q.type === "PHOTO" || visible.has(q.key));
        if (shown.length === 0 && !section.intro) return null;
        return (
          <Card key={section.key} title={section.title} intro={section.intro}>
            {rows(shown).map((row) => {
              const fields = row.map((q) => (
                <Field
                  key={q.key}
                  q={q}
                  uid={uid}
                  value={answers[q.key]}
                  onChange={(v) => setAnswers((a) => ({ ...a, [q.key]: v }))}
                  photoError={photoError}
                  onPhotoError={setPhotoError}
                />
              ));
              return row.length === 2 ? (
                <div key={row[0].key} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {fields}
                </div>
              ) : (
                fields
              );
            })}
          </Card>
        );
      })}

      <Card title="Qui verra ta fiche ?">
        <p className="text-sm text-ink-muted">{consentIntro}</p>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-ink">
          <Checkbox
            name="consent"
            value="true"
            checked={consent}
            onChange={(e) => {
              setConsent(e.target.checked);
              setConsentError(undefined);
            }}
            required
            className="mt-0.5"
          />
          <span>{CONSENT_LABEL}</span>
        </label>
        {consentError && <p className="text-[13px] text-danger">{consentError}</p>}
      </Card>

      {/* Champ piège anti-robot : invisible pour les humains */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px]" />

      {preview ? (
        <p className="text-center text-xs text-ink-muted">Aperçu : rien n&apos;est envoyé.</p>
      ) : (
        <>
          <div>
            <TurnstileWidget siteKey={turnstileSiteKey} onToken={setTurnstileToken} resetSignal={turnstileReset} />
            {!turnstileToken && <p className="mt-1 text-xs text-ink-muted">Vérification anti-robots requise pour envoyer la fiche.</p>}
          </div>

          {!consent && <p className="text-center text-xs text-ink-muted">Coche l&apos;accord ci-dessus pour envoyer ta fiche.</p>}
        </>
      )}
      <Button type="submit" className="w-full" disabled={preview || submitting || !turnstileToken || !consent}>
        {submitting ? "Envoi en cours…" : "Envoyer ma fiche"}
      </Button>
    </form>
  );
}
