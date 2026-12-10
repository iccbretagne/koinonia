import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  POST: {
    summary: "Envoi d'une candidature au service par le formulaire public",
    description:
      "Spec 077. 411 sans Content-Length et 413 au-delà de 9 Mo, avant lecture du corps. 404 si l'église est inconnue ou n'a pas de département de fonction « Vie des STAR (PVS) ». Limitée à 5 envois par minute et par IP, protégée par Turnstile (400) et par un champ piège (faux succès). La photo est obligatoire : format décodé JPEG, PNG, WebP ou HEIC (jamais de SVG), 8 Mo au plus, réencodée en JPEG 600 × 800 sans métadonnées. Le consentement est requis. Spec 103 : les réponses (`answers`, JSON par clé de question, 64 Ko au plus) sont validées par le moteur de formulaires sur la version vue (`formVersion` : « 0 » pour le formulaire par défaut, sinon l'identifiant de version), acceptée si elle est en ligne ou remplacée depuis moins de 24 h ; sinon 409 `{ code: FORM_CHANGED, form }` avec le formulaire en ligne. Au moins un téléphone ou un email (400). Notifie l'équipe PVS (lien seul) et met en copie l'adresse email du PVS. Renvoie le lien de rendez-vous d'entretien du candidat (`manageToken`, spec 082) ; aucun autre identifiant. Sans créneau libre, la candidature est « À planifier ».",
    access: "public",
    body: {
      contentType: "multipart/form-data",
      description:
        "`publicApplicationSchema` de `@/modules/serving/schemas` : `formVersion`, `answers` (JSON), `consent`, `turnstileToken`, `website` (piège, vide), plus `photo` (image)",
    },
    status: 201,
    response: "`{ ok: true, manageToken }`",
  },
});
