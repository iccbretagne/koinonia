import { z } from "zod";
import { describeSchemas, explainIssues, type SiteDescription } from "@/lib/site-engine/describe";
import { backgroundSchema, blockSchema, pageSchema, sectionSchema, siteDocumentSchema, themeSchema } from "@/lib/site-engine/site-schemas";

export { describeSiteText, explainIssues, type FieldDoc, type SiteDescription } from "@/lib/site-engine/describe";

/**
 * Description des schémas du site d'événement (spec 084), générée à partir des schémas Zod
 * (`@/lib/site-engine/describe`). Sert l'outil MCP `describe_site_blocks` et les messages d'erreur
 * qui listent les clés ou les `kind` permis. Pur, sans dépendance au runtime.
 */

export const SITE_SUBJECTS = ["theme", "band", "page", "background"] as const;

/** Tous les blocs, puis thème, bande, page et fonds ; `only` limite à un `kind` de bloc ou un sujet. */
export function describeSite(only?: string): SiteDescription[] {
  const all = describeSchemas(blockSchema, { theme: themeSchema, band: sectionSchema, page: pageSchema, background: backgroundSchema });
  return only ? all.filter((d) => d.subject === only) : all;
}

/** Validation d'un document complet avec ces messages (utilisée par les outils MCP). */
export const explainDocumentIssues = (issues: readonly z.core.$ZodIssue[], data: unknown) => explainIssues(issues, siteDocumentSchema, data);
