import { paths } from "@/lib/paths";

/**
 * Écrans Finances ouverts par des droits délégués (spec 107), dans l'ordre du menu. Pur : partagé
 * par la navigation, le bandeau d'église et la vue régionale. Ne décide d'aucun droit.
 */
export function steeringPages(
  capabilities: Iterable<string>,
  { hasShuttle = true }: { readonly hasShuttle?: boolean } = {}
): { href: string; label: string }[] {
  const set = new Set(capabilities);
  return [
    ...(set.has("accounting.read")
      ? [
          { href: paths.accounting.requests(), label: "Demandes comptables" },
          { href: paths.accounting.stats(), label: "Statistiques" },
        ]
      : []),
    ...(set.has("shuttle.read") && hasShuttle ? [{ href: paths.accounting.navette(), label: "Navette" }] : []),
    ...(set.has("treasury.read") ? [{ href: paths.accounting.tresorerie(), label: "Trésorerie" }] : []),
  ];
}
