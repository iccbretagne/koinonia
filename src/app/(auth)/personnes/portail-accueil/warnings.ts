import { JOURNEY_LABEL, type ButtonTarget, type SiteDocument } from "@/lib/site-engine/site-schemas";

type JourneyTarget = Extract<ButtonTarget, { journey: unknown }>;

/** Ce que le public ne verra pas : démarches indisponibles, chaîne WhatsApp sans adresse. */
export function portalWarnings(doc: SiteDocument, available: (target: JourneyTarget) => boolean): string[] {
  const missing = new Set<string>();
  let channelWithoutUrl = false;
  const walk = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    const record = value as Record<string, unknown>;
    if (record.hidden === true) return;
    if (record.kind === "channel" && !record.url) channelWithoutUrl = true;
    if ("journey" in record) {
      const target = record as unknown as JourneyTarget;
      if (!available(target)) missing.add(typeof target.journey === "string" ? JOURNEY_LABEL[target.journey] : `Formulaire « ${target.journey.form} »`);
    }
    Object.values(record).forEach(walk);
  };
  walk(doc.pages);
  return [
    ...[...missing].map((label) => `Démarche indisponible : ${label}. Ses boutons sont masqués.`),
    ...(channelWithoutUrl ? ["La chaîne WhatsApp n'a pas d'adresse : le bloc est masqué."] : []),
  ];
}
