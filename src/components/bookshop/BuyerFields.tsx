"use client";

import RadioGroup from "@/components/ui/RadioGroup";
import type { BookshopBuyerAge, BookshopBuyerGender } from "@/generated/prisma/enums";
import { BUYER_AGES, BUYER_AGE_LABEL, BUYER_GENDERS, BUYER_GENDER_LABEL } from "@/modules/bookshop/schemas";

/** Profil de l'acheteur, sans nom, noté à l'encaissement : ne sert qu'aux statistiques. */
export interface Buyer {
  readonly gender: BookshopBuyerGender | null;
  readonly age: BookshopBuyerAge | null;
  readonly star: boolean | null;
}
export const NO_BUYER: Buyer = { gender: null, age: null, star: null };

const NONE = "NONE";
const none = { value: NONE, label: "Non renseigné" } as const;

/**
 * Profil de l'acheteur en un toucher par question (spec 097, lot 8f) : des pastilles plutôt que
 * des listes déroulantes, pour qu'il soit noté à chaque vente — les statistiques en dépendent.
 * « Non renseigné » reste le choix par défaut : rien n'est jamais deviné.
 */
export default function BuyerFields({ value, onChange }: { readonly value: Buyer; readonly onChange: (b: Buyer) => void }) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 font-semibold text-ink">Acheteur (facultatif, sans nom, pour les statistiques)</legend>
      <RadioGroup
        legend="Genre"
        variant="chips"
        value={value.gender ?? NONE}
        onChange={(v) => onChange({ ...value, gender: v === NONE ? null : (v as BookshopBuyerGender) })}
        options={[...BUYER_GENDERS.map((g) => ({ value: g, label: BUYER_GENDER_LABEL[g] })), none]}
      />
      <RadioGroup
        legend="Âge"
        variant="chips"
        value={value.age ?? NONE}
        onChange={(v) => onChange({ ...value, age: v === NONE ? null : (v as BookshopBuyerAge) })}
        options={[...BUYER_AGES.map((a) => ({ value: a, label: BUYER_AGE_LABEL[a] })), none]}
      />
      <RadioGroup
        legend="STAR"
        variant="chips"
        value={value.star === null ? NONE : value.star ? "yes" : "no"}
        onChange={(v) => onChange({ ...value, star: v === NONE ? null : v === "yes" })}
        options={[{ value: "yes", label: "STAR" }, { value: "no", label: "Pas STAR" }, none]}
      />
    </fieldset>
  );
}
