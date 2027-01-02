/**
 * Champs propres aux demandes de la Navette (décision du 2 janvier 2027) : nature de la dépense,
 * loueur, litres, kilomètres, et suivi de la caution versée jusqu'à sa restitution. Règles pures,
 * partagées par les routes, les écrans et les tests. La comptabilité n'importe jamais `shuttle` :
 * la liste des natures est propre à ce module (mêmes libellés que l'ancien registre).
 */

export const SHUTTLE_NATURES = [
  "FUEL",
  "MILEAGE",
  "RENTAL",
  "DEPOSIT",
  "TOLL_PARKING",
  "CLEANING",
  "DAMAGE_FINE",
  "INSURANCE",
  "OTHER",
] as const;

export type ShuttleNature = (typeof SHUTTLE_NATURES)[number];

export const SHUTTLE_NATURE_LABELS: Record<ShuttleNature, string> = {
  FUEL: "Carburant",
  MILEAGE: "Frais kilométriques",
  RENTAL: "Location de véhicule",
  DEPOSIT: "Caution versée",
  TOLL_PARKING: "Péage / parking",
  CLEANING: "Nettoyage / lavage",
  DAMAGE_FINE: "Franchise, sinistre ou amende",
  INSURANCE: "Assurance",
  OTHER: "Autre",
};

/** Loueur proposé par défaut pour une location ou une caution. */
export const DEFAULT_SHUTTLE_VENDOR = "Super U Location";

/** Le loueur n'a de sens que pour ces natures. */
export const NATURES_WITH_VENDOR: readonly ShuttleNature[] = ["RENTAL", "DEPOSIT", "DAMAGE_FINE", "FUEL"];

export function isShuttleNature(value: unknown): value is ShuttleNature {
  return typeof value === "string" && (SHUTTLE_NATURES as readonly string[]).includes(value);
}

export interface ShuttleFieldsInput {
  shuttleNature?: string | null;
  shuttleVendor?: string | null;
  shuttleLiters?: number | null;
  shuttleKm?: number | null;
}

export interface ShuttleFieldsData {
  shuttleNature: ShuttleNature | null;
  shuttleVendor: string | null;
  shuttleLiters: number | null;
  shuttleKm: number | null;
}

const EMPTY: ShuttleFieldsData = { shuttleNature: null, shuttleVendor: null, shuttleLiters: null, shuttleKm: null };

/**
 * Colonnes à écrire : rien hors de la Navette (les champs envoyés sont ignorés), et chaque
 * précision seulement pour la nature qui la porte (litres : carburant ; km : frais kilométriques).
 */
export function shuttleFieldsFor(departmentFunction: string | null | undefined, input: ShuttleFieldsInput): ShuttleFieldsData {
  if (departmentFunction !== "NAVETTE" || !isShuttleNature(input.shuttleNature)) return EMPTY;
  const nature = input.shuttleNature;
  const vendor = input.shuttleVendor?.trim();
  return {
    shuttleNature: nature,
    shuttleVendor: NATURES_WITH_VENDOR.includes(nature) && vendor ? vendor.slice(0, 100) : null,
    shuttleLiters: nature === "FUEL" && input.shuttleLiters && input.shuttleLiters > 0 ? Math.round(input.shuttleLiters * 100) / 100 : null,
    shuttleKm: nature === "MILEAGE" && input.shuttleKm && input.shuttleKm > 0 ? Math.round(input.shuttleKm) : null,
  };
}

export interface DepositInput {
  status: string;
  shuttleNature?: string | null;
  depositReturnedAt?: Date | string | null;
}

/** Caution versée et pas encore restituée : la compta attend son retour. */
export function isDepositPending(r: DepositInput): boolean {
  return r.shuttleNature === "DEPOSIT" && r.status === "APPROVED" && !r.depositReturnedAt;
}
