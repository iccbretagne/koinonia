/**
 * Démarches du portail d'accueil (spec 094) : traduites ici, dans `src/app/`, en adresses des
 * parcours **existants** des autres modules — `portal` n'en importe aucun. Démarche désactivée,
 * close ou non configurée : `null`, le portail masque le bouton et l'éditeur l'explique.
 */
import { prisma } from "@/lib/prisma";
import { registry } from "@/lib/registry";
import { getTurnstileSiteKey } from "@/lib/turnstile";
import type { JourneyLinks } from "@/lib/site-engine/site-schemas";
import { loadAnswerableForm } from "@/modules/forms";
import { resolvePublicChurch } from "@/modules/serving";

/** Site des Familles de l'instance, en https seulement ; aucune adresse par défaut. */
function familiesUrl(): string | null {
  const url = process.env.NEXT_PUBLIC_FAMILIES_URL || process.env.FAMILLES_URL;
  return url?.startsWith("https://") ? url : null;
}

/** Formulaires de l'église ouverts au public en ce moment. */
async function openForms(churchId: string, churchSlug: string) {
  if (!registry.has("forms")) return [];
  const rows = await prisma.form.findMany({
    where: { churchId, access: "PUBLIC", status: "PUBLISHED", deletedAt: null },
    select: { slug: true, title: true },
    orderBy: { title: "asc" },
  });
  const open = await Promise.all(rows.map(async (row) => ((await loadAnswerableForm(churchSlug, row.slug)) ? row : null)));
  return open.filter((row) => row !== null);
}

export async function portalJourneys(churchId: string, churchSlug: string | null): Promise<{ journeys: JourneyLinks; forms: { slug: string; title: string }[] }> {
  const none: JourneyLinks = { family: null, families: familiesUrl(), appointment: null, serving: null, forms: {} };
  if (!churchSlug) return { journeys: none, forms: [] };
  // Les formulaires publics exigent la vérification anti-robot : sans elle, ils ne s'envoient pas.
  const captcha = !!getTurnstileSiteKey();
  const forms = captcha ? await openForms(churchId, churchSlug) : [];
  const serving = captcha && registry.has("serving") && !!(await resolvePublicChurch(churchSlug));
  return {
    journeys: {
      ...none,
      family: captcha && registry.has("integration") ? `/rejoindre/${churchSlug}` : null,
      appointment: captcha && registry.has("care") ? `/agenda-public/${churchSlug}` : null,
      serving: serving ? `/servir/${churchSlug}` : null,
      forms: Object.fromEntries(forms.map((f) => [f.slug, `/f/${churchSlug}/${f.slug}`])),
    },
    forms,
  };
}
