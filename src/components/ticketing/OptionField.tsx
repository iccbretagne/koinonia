"use client";

import { useId, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Button, Checkbox, RadioGroup, Select } from "@/components/ui";
import {
  applicableOptionIds,
  formatEuros,
  missingChoiceMessage,
  missingRequired,
  pruneSelected,
  type PublicOption,
} from "@/modules/ticketing/schemas";

export type Choice = { variantId?: string; quantity: number };
export type Choices = Record<string, Choice | undefined>;

export function optionAmount(option: PublicOption, choice: Choice | undefined): number {
  if (!choice) return 0;
  return option.price * (option.type === "QUANTITY" ? choice.quantity : 1);
}

const chosenIds = (choices: Choices) => Object.keys(choices).filter((id) => choices[id]);

/** Choix nettoyés des options qui ne sont plus proposées (spec 100), en cascade. */
export function pruneChoices(options: PublicOption[], choices: Choices): Choices {
  const kept = pruneSelected(options, chosenIds(choices));
  return Object.fromEntries(Object.entries(choices).filter(([id, c]) => c && kept.has(id)));
}

/** Premier choix obligatoire manquant d'un porteur, en message prêt à afficher, ou `null`. */
export function missingChoice(options: PublicOption[], choices: Choices, who: string): string | null {
  // Menu retenu dans un groupe sans plat choisi : le plat est toujours à choisir explicitement.
  const noDish = options.find((o) => o.type === "CHOICE" && choices[o.id] && !choices[o.id]?.variantId);
  if (noDish) return `${who} : choisissez le plat pour « ${noDish.label} ».`;
  const [missing] = missingRequired(options, chosenIds(choices));
  return missing ? missingChoiceMessage(who, missing) : null;
}

const mandatory = " (obligatoire)";

export function toSelections(options: PublicOption[], choices: Choices) {
  return options
    .filter((o) => choices[o.id])
    .map((o) => ({ optionId: o.id, variantId: choices[o.id]?.variantId ?? null, quantity: choices[o.id]?.quantity ?? 1 }));
}

/** Champ d'une option : menu (choix unique), quantité ou case à cocher. */
export default function OptionField({
  option,
  choice,
  onChange,
  label,
  mustPick = false,
}: {
  readonly option: PublicOption;
  readonly choice: Choice | undefined;
  readonly onChange: (next: Choice | undefined) => void;
  /** Libellé du menu à la place de celui de l'option (option déjà nommée par son groupe). */
  readonly label?: string;
  /** Menu déjà retenu (groupe au choix unique) : le plat est exigé, sans « Aucun ». */
  readonly mustPick?: boolean;
}) {
  const price = option.price > 0 ? ` (${formatEuros(option.price)})` : "";
  const soldOut = option.remaining === 0 && !choice;
  const exact = option.required || mustPick;
  const req = exact ? mandatory : "";
  if (option.type === "CHOICE") {
    // Obligatoire : jamais « Aucun », ni plat présélectionné ; « Choisir… » tant que rien n'est choisi.
    const picked = choice?.variantId;
    const placeholder = soldOut ? "Épuisé" : exact ? (picked ? undefined : "Choisir…") : "Aucun";
    return (
      <Select
        label={`${label ?? `${option.label}${price}`}${req}`}
        value={choice?.variantId ?? ""}
        disabled={soldOut}
        required={exact}
        placeholder={placeholder}
        hint={option.description ?? undefined}
        options={option.variants.map((v) => ({
          value: v.id,
          label: [v.label, v.allergens && `— allergènes : ${v.allergens}`, v.remaining === 0 && "(épuisé)"].filter(Boolean).join(" "),
        }))}
        onChange={(e) => onChange(e.target.value ? { variantId: e.target.value, quantity: 1 } : mustPick ? { quantity: 1 } : undefined)}
      />
    );
  }
  if (option.type === "QUANTITY") {
    const qty = choice?.quantity ?? 0;
    const set = (n: number) => onChange(n > 0 ? { quantity: n } : undefined);
    return (
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[15px] font-medium text-ink">{option.label}{price}{req}</p>
          {option.description && <p className="text-[13px] text-ink-muted">{option.description}</p>}
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" size="sm" aria-label={`Moins de ${option.label}`} disabled={qty === 0} onClick={() => set(qty - 1)}>
            <Minus className="size-4" aria-hidden="true" />
          </Button>
          <span className="w-6 text-center font-semibold" aria-live="polite">{qty}</span>
          <Button type="button" variant="secondary" size="sm" aria-label={`Plus de ${option.label}`} disabled={soldOut || qty >= 20} onClick={() => set(qty + 1)}>
            <Plus className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    );
  }
  return (
    <label className="flex min-h-11 items-center gap-3">
      <Checkbox checked={!!choice} disabled={soldOut} onChange={(e) => onChange(e.target.checked ? { quantity: 1 } : undefined)} />
      <span className="text-[15px] text-ink">
        {option.label}
        {price}
        {req}
        {soldOut && " — épuisé"}
      </span>
    </label>
  );
}

type Entry = { kind: "single"; option: PublicOption } | { kind: "group"; name: string; options: PublicOption[] };

/** Options dans l'ordre, celles d'un même groupe réunies à la place de la première. */
function entries(options: PublicOption[]): Entry[] {
  const out: Entry[] = [];
  const groups = new Map<string, PublicOption[]>();
  for (const o of options) {
    if (!o.choiceGroup) {
      out.push({ kind: "single", option: o });
      continue;
    }
    const list = groups.get(o.choiceGroup);
    if (list) list.push(o);
    else {
      const fresh = [o];
      groups.set(o.choiceGroup, fresh);
      out.push({ kind: "group", name: o.choiceGroup, options: fresh });
    }
  }
  return out;
}

/** Valeur du choix « Aucun » (les identifiants d'option ne sont jamais vides). */
const NONE = "__none__";

/** Groupe au choix unique : un bouton radio par option (« Aucun » compris), puis son détail. */
function ChoiceGroup({
  name,
  options,
  choices,
  onChange,
}: {
  readonly name: string;
  readonly options: PublicOption[];
  readonly choices: Choices;
  readonly onChange: (next: Choices) => void;
}) {
  const radio = useId();
  const picked = options.find((o) => choices[o.id]) ?? null;
  const [focus, setFocus] = useState<string | null>(picked?.id ?? null);
  const current = picked?.id ?? focus;
  function pick(id: string | null) {
    setFocus(id);
    const next: Choices = { ...choices };
    for (const o of options) delete next[o.id];
    const option = options.find((o) => o.id === id);
    // Choisie d'emblée (quantité 1) ; un menu sans plat présélectionné : le plat se choisit ensuite.
    if (option) next[option.id] = { quantity: 1 };
    onChange(next);
  }
  const detail = options.find((o) => o.id === current && o.type !== "CHECKBOX");
  // Groupe obligatoire (spec 100) : une seule question, sans « Aucun ».
  const required = options.some((o) => o.required);
  return (
    <div className="space-y-2">
      <RadioGroup
        legend={
          <>
            {name} <span className="font-normal text-ink-muted">({required ? "un seul choix, obligatoire" : "un seul choix"})</span>
          </>
        }
        name={radio}
        value={current ?? (required ? "" : NONE)}
        onChange={(v) => pick(v === NONE ? null : v)}
        options={[
          ...(required ? [] : [{ value: NONE, label: "Aucun" }]),
          ...options.map((o) => {
            const soldOut = o.remaining === 0 && !choices[o.id];
            return {
              value: o.id,
              label: `${o.label}${o.price > 0 ? ` (${formatEuros(o.price)})` : ""}${soldOut ? " — épuisé" : ""}`,
              description: o.description || undefined,
              disabled: soldOut,
            };
          }),
        ]}
      />
      {detail && (
        <div className="pl-8">
          <OptionField
            option={detail}
            label={detail.type === "CHOICE" ? "Plat" : undefined}
            mustPick={detail.type === "CHOICE"}
            choice={choices[detail.id]}
            onChange={(c) => onChange({ ...choices, [detail.id]: c })}
          />
        </div>
      )}
    </div>
  );
}

/** Liste des options d'un porteur (participant ou réservation), groupes au choix unique compris. */
export function OptionList({
  options,
  choices,
  onChange,
}: {
  readonly options: PublicOption[];
  readonly choices: Choices;
  readonly onChange: (next: Choices) => void;
}) {
  // Seules les options proposées s'affichent ; un choix devenu sans objet est retiré (spec 100).
  const applicable = applicableOptionIds(options, chosenIds(choices));
  const shown = options.filter((o) => applicable.has(o.id));
  const change = (next: Choices) => onChange(pruneChoices(options, next));
  return (
    <>
      {entries(shown).map((e) =>
        e.kind === "single" ? (
          <OptionField key={e.option.id} option={e.option} choice={choices[e.option.id]} onChange={(c) => change({ ...choices, [e.option.id]: c })} />
        ) : (
          <ChoiceGroup key={`group-${e.name}`} name={e.name} options={e.options} choices={choices} onChange={change} />
        )
      )}
    </>
  );
}
