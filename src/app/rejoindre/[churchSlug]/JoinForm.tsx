"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import TurnstileWidget from "@/components/TurnstileWidget";
import RadioGroup from "@/components/ui/RadioGroup";
import { AGE_RANGE_LABELS, AGE_RANGES, FORM_STEP_LABELS, INTENTION_LABELS } from "@/modules/integration/schemas";
import { buttonClasses } from "@/components/ui/button-classes";
import { controlClasses, textareaClasses } from "@/components/ui/field-classes";
import { isValidPhone } from "@/lib/phone";

type Intention = "DISCOVER" | "ACCOMPANY" | "JOIN_FAMILY" | "OTHER";

interface Props {
  readonly churchId: string;
  readonly churchName: string;
  /** Case « soin pastoral » — affichée seulement si `care` est actif (spec 052). */
  readonly showPastoralCare: boolean;
  /** Clé publique Turnstile lue côté serveur (spec 030). */
  readonly turnstileSiteKey: string;
  /** Information sur les données : texte simple, affiché tel quel (jamais interprété, spec 094). */
  readonly privacyNotice: string;
  /** Souhait prérempli par le portail des nouveaux (`?intention=`). */
  readonly initialIntention: "DISCOVER" | "ACCOMPANY" | "JOIN_FAMILY" | null;
}

type FieldErrors = Partial<Record<string, string>>;
type YesNo = "" | "yes" | "no";

const AGE_RANGE_OPTIONS = AGE_RANGES.map((value) => ({ value, label: AGE_RANGE_LABELS[value] }));

const CONTACT_OPTIONS = [
  { value: "NOW", label: "Oui, cette semaine", description: "On te contacte dans les prochains jours." },
  { value: "LATER", label: "Oui, mais plus tard", description: "On attendra un peu avant de t'appeler." },
];

const INTENTION_OPTIONS: { value: Intention; label: string; description: string }[] = [
  { value: "DISCOVER", label: INTENTION_LABELS.DISCOVER, description: "Comprendre qui nous sommes, à ton rythme." },
  { value: "ACCOMPANY", label: INTENTION_LABELS.ACCOMPANY, description: "Quelqu'un pour répondre à tes questions." },
  { value: "JOIN_FAMILY", label: INTENTION_LABELS.JOIN_FAMILY, description: "Un petit groupe de l'église dans ton quartier." },
  { value: "OTHER", label: INTENTION_LABELS.OTHER, description: "Dis-nous en quelques mots." },
];

const YES_NO = [
  { value: "yes", label: "Oui" },
  { value: "no", label: "Non" },
] as const;

/** Champ du serveur → étape qui le porte (pour ramener la personne à l'erreur). */
const FIELD_STEP: Record<string, number> = {
  firstName: 1, lastName: 1, ageRange: 1,
  contactConsent: 2,
  phone: 3, address: 3,
  firstVisit: 4, salvationCall: 4, intention: 4, intentionOther: 4, pastoralMessage: 4,
};

function FieldError({ errors, field }: { readonly errors: FieldErrors; readonly field: string }) {
  if (!errors[field]) return null;
  return <p className="mt-1 text-xs text-danger">{errors[field]}</p>;
}

interface Draft {
  id: string;
  secret: string;
}

/**
 * Formulaire public d'accueil par étapes horizontales (spec 100) : Identité → Recontact →
 * Coordonnées → Situation → Récapitulatif, avec un fil d'avancement. Chaque étape franchie est
 * enregistrée à l'état « non envoyé » (jamais l'appel au salut) ; le consentement, en une ligne,
 * se donne au récapitulatif, avant l'envoi.
 */
export default function JoinForm({ churchId, churchName, showPastoralCare, turnstileSiteKey, privacyNotice, initialIntention }: Props) {
  const uid = useId();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    ageRange: "",
    contactConsent: "NOW",
    phone: "",
    address: "",
    firstVisit: "" as YesNo,
    salvationCall: "" as YesNo,
    intention: (initialIntention ?? "") as Intention | "",
    intentionOther: "",
    pastoralCareRequested: false,
    pastoralMessage: "",
    dataConsent: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ salvation: boolean; pastoralCare: boolean; later: boolean } | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const draft = useRef<Draft | null>(null);
  const draftOpening = useRef<Promise<Draft | null> | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  /** Brouillon ouvert à la première saisie : un passage sans rien remplir n'est pas compté. */
  function ensureDraft(): Promise<Draft | null> {
    if (draft.current) return Promise.resolve(draft.current);
    draftOpening.current ??= fetch("/api/integration/drafts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ churchId }),
    })
      .then(async (res) => (res.ok ? ((draft.current = (await res.json()) as Draft), draft.current) : null))
      .catch(() => null);
    return draftOpening.current;
  }

  function set<K extends keyof typeof form>(field: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [field]: value }));
    if (fieldErrors[field]) setFieldErrors((e) => ({ ...e, [field]: undefined }));
    void ensureDraft();
  }

  /** Réponses enregistrables (jamais l'appel au salut, donnée religieuse gardée seulement à l'envoi). */
  function draftAnswers() {
    return {
      firstName: form.firstName || undefined,
      lastName: form.lastName || undefined,
      ageRange: form.ageRange || undefined,
      contactConsent: form.contactConsent,
      phone: form.phone || undefined,
      address: form.address || undefined,
      firstVisit: form.firstVisit ? form.firstVisit === "yes" : undefined,
      intention: form.intention || undefined,
      intentionOther: form.intention === "OTHER" ? form.intentionOther || undefined : undefined,
    };
  }

  async function saveStep(reached: number) {
    const d = await ensureDraft();
    if (!d) return;
    await fetch(`/api/integration/drafts/${d.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Draft-Secret": d.secret },
      body: JSON.stringify({ step: reached, answers: draftAnswers() }),
    }).catch(() => undefined);
  }

  function stepErrors(n: number): FieldErrors {
    const errs: FieldErrors = {};
    if (n === 1) {
      if (!form.firstName.trim()) errs.firstName = "Ton prénom est nécessaire.";
      if (!form.lastName.trim()) errs.lastName = "Ton nom est nécessaire.";
      if (!form.ageRange) errs.ageRange = "Choisis ta tranche d'âge.";
    }
    if (n === 3 && !form.phone.trim()) errs.phone = "Ton numéro est nécessaire pour qu'on t'appelle.";
    else if (n === 3 && !isValidPhone(form.phone)) errs.phone = "Ce numéro ne semble pas valide. Pour un numéro étranger, commence par l'indicatif (ex : +225…).";
    if (n === 4) {
      if (!form.firstVisit) errs.firstVisit = "Réponds par oui ou non.";
      if (!form.salvationCall) errs.salvationCall = "Réponds par oui ou non.";
      if (!form.intention) errs.intention = "Choisis ce que tu souhaites.";
    }
    return errs;
  }

  function goTo(n: number) {
    setStep(n);
    setGlobalError(null);
    requestAnimationFrame(() => titleRef.current?.focus());
  }

  function next() {
    const errs = stepErrors(step);
    if (Object.keys(errs).length) {
      setFieldErrors(errs);
      return;
    }
    const reached = Math.min(FORM_STEP_LABELS.length, step + 1);
    void saveStep(reached);
    goTo(reached);
  }

  async function submit() {
    if (!form.dataConsent) {
      setFieldErrors({ dataConsent: "Ton accord est nécessaire pour envoyer le formulaire." });
      return;
    }
    if (!turnstileToken) {
      setGlobalError("Merci de compléter la vérification anti-robots.");
      return;
    }
    setSubmitting(true);
    setGlobalError(null);
    setFieldErrors({});
    const firstVisit = form.firstVisit === "yes";
    try {
      const res = await fetch("/api/integration/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          phone: form.phone.trim(),
          address: form.address.trim() || undefined,
          ageRange: form.ageRange,
          churchStatus: firstVisit ? "VISITOR" : "REGULAR",
          contactConsent: form.contactConsent,
          firstVisit,
          salvationCall: form.salvationCall === "yes",
          intention: form.intention || undefined,
          intentionOther: form.intention === "OTHER" ? form.intentionOther.trim() || undefined : undefined,
          pastoralCareRequested: form.pastoralCareRequested,
          pastoralMessage: form.pastoralMessage || undefined,
          dataConsent: true,
          churchId,
          turnstileToken,
          draftId: draft.current?.id,
          draftSecret: draft.current?.secret,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json.details?.length) {
          const errs: FieldErrors = {};
          for (const d of json.details as { field: string; message: string }[]) errs[d.field] = d.message;
          setFieldErrors(errs);
          const first = Math.min(...Object.keys(errs).map((f) => FIELD_STEP[f] ?? 5));
          goTo(first);
          setGlobalError("Une réponse est à corriger.");
        } else {
          setGlobalError(json.error ?? "Une erreur est survenue. Réessaie.");
        }
        setTurnstileReset((n) => n + 1);
      } else {
        setDone({ salvation: form.salvationCall === "yes", pastoralCare: form.pastoralCareRequested, later: form.contactConsent === "LATER" });
      }
    } catch {
      setGlobalError("Une erreur réseau est survenue. Réessaie.");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    const teams = [
      form.firstVisit === "yes" || !done.salvation ? "l'équipe d'accueil va prendre de tes nouvelles" : null,
      done.salvation ? "l'équipe MSDP te contactera pour t'accompagner dans tes premiers pas" : null,
    ].filter(Boolean);
    return (
      <div className="space-y-4 rounded-card border border-success/30 bg-surface p-6 text-center sm:p-8">
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-success-soft text-success">
          <Check aria-hidden="true" className="size-7" strokeWidth={1.75} />
        </div>
        <h2 className="font-display text-[22px] font-bold leading-7 text-ink">Merci {form.firstName} !</h2>
        <p className="text-[15px] text-ink-muted">
          C&apos;est envoyé : {teams.join(", et ")}
          {done.later ? ", un peu plus tard comme tu l'as souhaité" : ""}.
        </p>
        {done.pastoralCare && (
          <p className="rounded-control border border-warning/30 bg-warning-soft px-4 py-3 text-left text-sm text-warning">
            Ta demande de soin pastoral a aussi été enregistrée. Un pasteur te contactera séparément.
          </p>
        )}
      </div>
    );
  }

  const total = FORM_STEP_LABELS.length;
  const answer = (v: string | undefined | null) => (v && v.trim() ? v : "—");
  const yesNo = (v: YesNo) => (v === "yes" ? "Oui" : v === "no" ? "Non" : "—");

  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
      {/* Fil d'avancement : l'étape, la suivante, pour ne pas croire à un formulaire sans fin. */}
      <div className="border-b border-line px-4 pb-3 pt-4 sm:px-6">
        <div className="grid grid-cols-5 gap-1" aria-hidden="true">
          {FORM_STEP_LABELS.map((label, i) => (
            <span key={label} className={`h-1.5 rounded-full transition-colors ${i < step ? "bg-brand" : "bg-line"}`} />
          ))}
        </div>
        <p className="mt-2 flex justify-between gap-3 text-[13px] text-ink-muted" aria-live="polite">
          <span>
            Étape <strong className="text-ink">{step}</strong> sur {total} · {FORM_STEP_LABELS[step - 1]}
          </span>
          <span>{step < total ? `Ensuite : ${FORM_STEP_LABELS[step]}` : "Dernière étape"}</span>
        </p>
      </div>

      <div className="space-y-4 px-4 py-5 sm:px-6">
        {step === 1 && (
          <StepTitle ref={titleRef} title="Qui es-tu ?" hint="Pour que l'équipe sache comment t'appeler." />
        )}
        {step === 1 && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField id={`${uid}-firstName`} label="Prénom" value={form.firstName} onChange={(v) => set("firstName", v)} errors={fieldErrors} field="firstName" autoComplete="given-name" />
              <TextField id={`${uid}-lastName`} label="Nom" value={form.lastName} onChange={(v) => set("lastName", v)} errors={fieldErrors} field="lastName" autoComplete="family-name" />
            </div>
            <RadioGroup legend="Tranche d'âge" variant="chips" name="ageRange" options={AGE_RANGE_OPTIONS} value={form.ageRange} onChange={(v) => set("ageRange", v)} error={fieldErrors.ageRange} />
          </>
        )}

        {step === 2 && (
          <>
            <StepTitle ref={titleRef} title="On peut te recontacter ?" hint="Un membre de l'équipe t'appellera pour faire connaissance. Rien ne t'engage." />
            <RadioGroup legend="Quand ?" hideLegend variant="cards" name="contactConsent" options={CONTACT_OPTIONS} value={form.contactConsent} onChange={(v) => set("contactConsent", v)} error={fieldErrors.contactConsent} />
          </>
        )}

        {step === 3 && (
          <>
            <StepTitle ref={titleRef} title="Tes coordonnées" hint="Seule l'équipe qui t'accompagne les voit." />
            <TextField id={`${uid}-phone`} label="Téléphone" type="tel" inputMode="tel" value={form.phone} onChange={(v) => set("phone", v)} errors={fieldErrors} field="phone" placeholder="Ex : 06 12 34 56 78" autoComplete="tel" />
            <TextField
              id={`${uid}-address`}
              label="Ton quartier ou ta commune"
              optional
              value={form.address}
              onChange={(v) => set("address", v)}
              errors={fieldErrors}
              field="address"
              hint="Pour qu'une personne de l'église qui habite près de chez toi puisse prendre de tes nouvelles."
              autoComplete="address-level2"
            />
          </>
        )}

        {step === 4 && (
          <>
            <StepTitle ref={titleRef} title="Ta situation" hint="Trois questions et c'est presque fini." />
            <RadioGroup legend="C'est ta première fois avec nous ?" variant="chips" name="firstVisit" options={YES_NO} value={form.firstVisit} onChange={(v) => set("firstVisit", v)} error={fieldErrors.firstVisit} />
            <RadioGroup legend="As-tu fait l'appel au salut ?" variant="chips" name="salvationCall" options={YES_NO} value={form.salvationCall} onChange={(v) => set("salvationCall", v)} error={fieldErrors.salvationCall} />
            <RadioGroup legend="Ce que tu souhaites" variant="cards" name="intention" options={INTENTION_OPTIONS} value={form.intention} onChange={(v) => set("intention", v)} error={fieldErrors.intention} />
            {form.intention === "OTHER" && (
              <TextField id={`${uid}-other`} label="Dis-nous en quelques mots" value={form.intentionOther} onChange={(v) => set("intentionOther", v)} errors={fieldErrors} field="intentionOther" placeholder="Ex : servir, poser une question…" maxLength={300} />
            )}
            {showPastoralCare && (
              <div className="space-y-2 rounded-control border border-line p-3">
                <label className="flex cursor-pointer items-start gap-3 text-[15px] text-ink">
                  <input type="checkbox" className="mt-1 size-5 shrink-0 accent-brand" checked={form.pastoralCareRequested} onChange={(e) => set("pastoralCareRequested", e.target.checked)} />
                  <span>
                    Je souhaite être accompagné·e par l&apos;équipe des soins pastoraux
                    <span className="block text-[13px] text-ink-muted">Une épreuve, des blessures, des difficultés dont tu voudrais parler.</span>
                  </span>
                </label>
                {form.pastoralCareRequested && (
                  <textarea
                    aria-label="Précise ta demande (facultatif)"
                    value={form.pastoralMessage}
                    onChange={(e) => set("pastoralMessage", e.target.value)}
                    rows={3}
                    placeholder="Précise ta demande (facultatif)"
                    className={`${textareaClasses(false)} resize-none`}
                  />
                )}
              </div>
            )}
          </>
        )}

        {step === 5 && (
          <>
            <StepTitle ref={titleRef} title="Récapitulatif" hint="Vérifie tes réponses avant d'envoyer." />
            <RecapCard title="Identité" onEdit={() => goTo(1)} rows={[["Nom", `${form.firstName} ${form.lastName}`], ["Âge", form.ageRange ? AGE_RANGE_LABELS[form.ageRange as keyof typeof AGE_RANGE_LABELS] : "—"]]} />
            <RecapCard title="Recontact" onEdit={() => goTo(2)} rows={[["Quand", form.contactConsent === "LATER" ? "Oui, mais plus tard" : "Oui, cette semaine"]]} />
            <RecapCard title="Coordonnées" onEdit={() => goTo(3)} rows={[["Téléphone", answer(form.phone)], ["Quartier", answer(form.address)]]} />
            <RecapCard
              title="Situation"
              onEdit={() => goTo(4)}
              rows={[
                ["Première fois", yesNo(form.firstVisit)],
                ["Appel au salut", yesNo(form.salvationCall)],
                ["Souhait", form.intention ? (form.intention === "OTHER" ? `Autre : ${answer(form.intentionOther)}` : INTENTION_LABELS[form.intention]) : "—"],
                ...(form.pastoralCareRequested ? ([["Soins pastoraux", "Oui"]] as [string, string][]) : []),
              ]}
            />
            <div className="rounded-control border border-line bg-surface-sunken p-3">
              <label className="flex cursor-pointer items-start gap-3 text-[15px] text-ink">
                <input
                  type="checkbox"
                  className="mt-1 size-5 shrink-0 accent-brand"
                  checked={form.dataConsent}
                  onChange={(e) => set("dataConsent", e.target.checked)}
                  aria-describedby={fieldErrors.dataConsent ? `${uid}-consent-error` : undefined}
                />
                <span>J&apos;accepte que {churchName} utilise ces informations pour me recontacter et m&apos;accompagner, pendant 24 mois au plus.</span>
              </label>
              <details className="ml-8 mt-1">
                <summary className="cursor-pointer text-sm font-semibold text-brand-text">En savoir plus</summary>
                {/* Texte simple : React l'échappe, les retours à la ligne sont conservés. */}
                <p className="mt-1 whitespace-pre-line break-words text-sm text-ink-muted">{privacyNotice}</p>
              </details>
              {fieldErrors.dataConsent && <p id={`${uid}-consent-error`} className="ml-8 mt-1 text-xs text-danger">{fieldErrors.dataConsent}</p>}
            </div>
            <TurnstileWidget siteKey={turnstileSiteKey} onToken={setTurnstileToken} resetSignal={turnstileReset} />
          </>
        )}

        {globalError && (
          <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
            {globalError}
          </p>
        )}
      </div>

      <div className="flex gap-3 border-t border-line px-4 py-4 sm:px-6">
        {step > 1 && (
          <button type="button" onClick={() => goTo(step - 1)} className={buttonClasses("secondary")}>
            Retour
          </button>
        )}
        {step < total ? (
          <button type="button" onClick={next} className={`${buttonClasses("primary")} flex-1`}>
            Continuer
          </button>
        ) : (
          <button type="button" onClick={submit} disabled={submitting || !form.dataConsent || !turnstileToken} className={`${buttonClasses("primary")} flex-1`}>
            {submitting ? "Envoi en cours…" : "Envoyer"}
          </button>
        )}
      </div>
    </div>
  );
}

function StepTitle({ ref, title, hint }: { readonly ref: React.Ref<HTMLHeadingElement>; readonly title: string; readonly hint: string }) {
  return (
    <div>
      <h2 ref={ref} tabIndex={-1} className="font-display text-[19px] font-bold leading-6 text-ink outline-none">
        {title}
      </h2>
      <p className="mt-1 text-sm text-ink-muted">{hint}</p>
    </div>
  );
}

function TextField({
  id,
  label,
  value,
  onChange,
  errors,
  field,
  optional = false,
  hint,
  ...input
}: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (v: string) => void;
  readonly errors: FieldErrors;
  readonly field: string;
  readonly optional?: boolean;
  readonly hint?: ReactNode;
  readonly type?: string;
  readonly inputMode?: "tel" | "text";
  readonly placeholder?: string;
  readonly autoComplete?: string;
  readonly maxLength?: number;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink-muted">
        {label} {optional && <span className="text-xs text-ink-subtle">(facultatif)</span>}
      </label>
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} className={controlClasses(Boolean(errors[field]))} {...input} type={input.type ?? "text"} />
      {hint && <p className="mt-1 text-[13px] text-ink-muted">{hint}</p>}
      <FieldError errors={errors} field={field} />
    </div>
  );
}

function RecapCard({ title, rows, onEdit }: { readonly title: string; readonly rows: [string, string][]; readonly onEdit: () => void }) {
  return (
    <section className="rounded-control border border-line px-3 py-2.5">
      <header className="flex items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-ink">{title}</h3>
        <button type="button" onClick={onEdit} className="min-h-11 px-2 text-sm font-semibold text-brand-text">
          Modifier
        </button>
      </header>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[15px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-muted">{k}</dt>
            <dd className="m-0 break-words text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
