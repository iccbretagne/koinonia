/**
 * Document du portail d'accueil (spec 094) : schéma propre à cet usage sur le moteur de pages
 * partagé (ADR-0034), et document de départ. Fichier pur (contrats d'API, éditeur client).
 */
import { z } from "zod";
import { blockOptions, channelBlockSchema, documentSchemaOf, journeyTargetSchema, linkTargets, type SiteDocument } from "@/lib/site-engine/site-schemas";

/** Destinations du portail : page, lien https, courriel, téléphone, ancre, démarche. */
const portalTargetSchema = z.union([...linkTargets, journeyTargetSchema]);
const portalBlockSchema = z.discriminatedUnion("kind", [...blockOptions(portalTargetSchema), channelBlockSchema]);
const portalPageKind = z.literal("content").describe("Page composée (le portail n'a pas de page automatique)");

export const portalDocumentSchema = documentSchemaOf(portalBlockSchema, portalPageKind).superRefine((doc, ctx) => {
  if ((doc as unknown as SiteDocument).theme.bookingLabel) ctx.addIssue({ code: "custom", path: ["theme", "bookingLabel"], message: "Le portail n'a pas d'inscription" });
  (doc as unknown as SiteDocument).pages.forEach((page, p) =>
    page.sections.forEach((section, s) =>
      section.blocks.forEach((block, b) => {
        if (block.kind !== "hero") return;
        const path = ["pages", p, "sections", s, "blocks", b];
        if (block.showCountdown) ctx.addIssue({ code: "custom", path: [...path, "showCountdown"], message: "Le portail n'a pas de compte à rebours" });
        if (block.buttonLabel) ctx.addIssue({ code: "custom", path: [...path, "buttonLabel"], message: "Le portail n'a pas d'inscription : utilisez « Bouton »" });
      })
    )
  );
});

/** Composition de départ d'un portail : générique, entièrement modifiable, sans image. */
export function defaultPortalDocument(churchName: string): SiteDocument {
  const join = (intention?: "discover" | "accompany" | "family") => ({ journey: "family" as const, ...(intention ? { intention } : {}) });
  return portalDocumentSchema.parse({
    theme: {
      colors: { primary: "#4c1d95", secondary: "#1e1b4b", accent: "#fbbf24", background: "#ffffff", text: "#1f2937" },
      fonts: { heading: "montserrat", body: "sourceSans" },
      background: { kind: "none" },
      animations: true,
    },
    pages: [
      {
        title: "Accueil",
        slug: "accueil",
        kind: "content",
        sections: [
          {
            background: { kind: "gradient", stops: ["secondary", "primary"], direction: "diagonal" },
            textColor: "background",
            width: "wide",
            blocks: [
              {
                kind: "hero",
                align: "left",
                title: "Bienvenue dans la famille !",
                highlight: "la famille",
                tagline: `${churchName.slice(0, 120)} est heureuse de vous accueillir. Ici, personne ne reste seul.`,
                button: { label: "Gardons le lien", target: join(), style: "accent" },
              },
            ],
          },
          {
            anchor: "decouvrons-nous",
            blocks: [
              { kind: "heading", title: "Découvrons-nous", subtitle: "Deux rendez-vous, dans l'ordre qui vous convient" },
              {
                kind: "cards",
                columns: 2,
                variant: "elevated",
                cards: [
                  { title: "Faisons connaissance", icon: "coffee", items: [], text: "Un moment convivial pour découvrir l'église et poser vos questions." },
                  { title: "Grandissons ensemble", icon: "sparkles", items: [], text: "Des bases pour avancer dans la foi, à votre rythme." },
                ],
              },
            ],
          },
          {
            background: { kind: "color", color: "secondary" },
            textColor: "background",
            width: "wide",
            blocks: [
              { kind: "heading", title: "Vivons notre foi ensemble" },
              {
                kind: "cards",
                columns: 4,
                variant: "elevated",
                cards: [
                  { title: "Rejoindre une famille", icon: "users", items: [], text: "Un petit groupe proche de chez vous.", link: join("family") },
                  { title: "Trouver une Famille d'Impact", icon: "map-pin", items: [], text: "Repérez celle qui est près de vous.", link: { journey: "families" } },
                  { title: "Grandir dans ma foi", icon: "flame", items: [], text: "Découvrez par où commencer.", link: { anchor: "decouvrons-nous" } },
                  { title: "Trouver ma place", icon: "heart", items: [], text: "Mettez vos talents au service des autres.", link: { journey: "serving" } },
                ],
              },
            ],
          },
          {
            blocks: [
              { kind: "heading", title: "La semaine de l'église", subtitle: "Nos rendez-vous habituels" },
              {
                kind: "schedule",
                rows: [
                  { icon: "sun", day: "Dimanche", title: "Culte de célébration", time: "Horaire à préciser" },
                  { icon: "users", day: "En semaine", title: "Familles et petits groupes", time: "Horaire à préciser" },
                ],
              },
              // Non affiché au public tant que l'adresse de la chaîne n'est pas saisie.
              { kind: "channel", title: "Ne manquez rien", text: "L'actualité, les changements et les invitations sont sur notre chaîne WhatsApp.", label: "Suivre la chaîne WhatsApp" },
            ],
          },
          {
            blocks: [
              { kind: "heading", title: "Restons connectés", subtitle: "Nous sommes là pour vous" },
              {
                kind: "links",
                items: [
                  { icon: "phone", label: "Besoin d'accompagnement", description: "Demander un rendez-vous", target: { journey: "appointment" } },
                  { icon: "mail", label: "Gardons le lien", description: "Laissez-nous vos coordonnées", target: join("discover") },
                  { icon: "star", label: "Servir", description: "Rejoindre un département", target: { journey: "serving" } },
                ],
              },
            ],
          },
          {
            background: { kind: "color", color: "primary" },
            textColor: "background",
            blocks: [
              {
                kind: "banner",
                layout: "horizontal",
                icon: "heart",
                background: { kind: "none" },
                title: "Personne ne devrait rester seul",
                tagline: "Faisons le premier pas ensemble.",
                button: { label: "Rejoindre une famille", target: join("family"), style: "accent" },
              },
            ],
          },
        ],
      },
    ],
  }) as unknown as SiteDocument;
}
