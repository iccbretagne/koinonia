import { z } from "zod";

/** Schémas et règles purs du pilotage délégué (spec 106), partagés avec l'écran. */

export interface CapabilityView {
  key: string;
  group: string;
  label: string;
  description: string;
  level: "read" | "partial" | "full";
  implies?: readonly string[];
}

export type PresetKey = "read" | "partial" | "full";

export const PRESETS: readonly { key: PresetKey; label: string; description: string }[] = [
  { key: "read", label: "Consultation", description: "Tout voir, sans rien modifier." },
  { key: "partial", label: "Pilotage partiel", description: "Consultation, et traitement des demandes comptables." },
  { key: "full", label: "Pilotage complet", description: "Demandes, trésorerie, clôture et navette." },
];

const RANK: Record<PresetKey, number> = { read: 0, partial: 1, full: 2 };

/** Droits d'un préréglage : tous ceux dont le niveau ne le dépasse pas. */
export function presetKeys(preset: PresetKey, capabilities: readonly CapabilityView[]): string[] {
  return capabilities.filter((c) => RANK[c.level] <= RANK[preset]).map((c) => c.key);
}

/** Préréglage exactement égal à la sélection, sinon `null` (choix à la carte). */
export function matchingPreset(keys: readonly string[], capabilities: readonly CapabilityView[]): PresetKey | null {
  const wanted = new Set(keys);
  const same = PRESETS.find((p) => {
    const set = presetKeys(p.key, capabilities);
    return set.length === wanted.size && set.every((k) => wanted.has(k));
  });
  return same?.key ?? null;
}

/**
 * Sélection retenue : clés connues seulement, avec les droits qu'elles supposent, dans l'ordre de
 * déclaration. Une clé inconnue (module désactivé, droit retiré) est écartée, jamais ouverte.
 */
export function normalizeCapabilities(
  keys: readonly string[],
  capabilities: readonly Pick<CapabilityView, "key" | "implies">[]
): string[] {
  const byKey = new Map(capabilities.map((c) => [c.key, c]));
  const kept = new Set<string>();
  const add = (key: string) => {
    const capability = byKey.get(key);
    if (!capability || kept.has(key)) return;
    kept.add(key);
    capability.implies?.forEach(add);
  };
  keys.forEach(add);
  return capabilities.filter((c) => kept.has(c.key)).map((c) => c.key);
}

const capabilityKeys = z.array(z.string().min(1).max(60)).min(1, "Choisissez au moins un droit").max(30);
const userIds = z.array(z.string().min(1).max(40)).max(50);
const churchId = z.string().min(1).max(40);

/** Code saisi : casse, espaces et tirets indifférents. */
export const codeSchema = z
  .string()
  .max(40)
  .transform((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, ""))
  .pipe(z.string().length(12, "Le code compte 12 caractères"));

export const overviewQuerySchema = z.object({ churchId });
export const createSchema = z.object({ churchId, capabilities: capabilityKeys }).strict();
export const previewSchema = z.object({ churchId, code: codeSchema }).strict();
export const acceptSchema = z
  .object({ churchId, code: codeSchema, allAccountants: z.boolean(), memberIds: userIds })
  .strict();
export const directSchema = z
  .object({ ownerChurchId: churchId, delegateChurchId: churchId, capabilities: capabilityKeys, allAccountants: z.boolean(), memberIds: userIds })
  .strict();
export const updateSchema = z
  .object({ capabilities: capabilityKeys.optional(), people: z.object({ allAccountants: z.boolean(), memberIds: userIds }).strict().optional() })
  .strict()
  .refine((v) => v.capabilities || v.people, "Rien à modifier");
export const contextSchema = z.object({ churchId: churchId.nullable() }).strict();
