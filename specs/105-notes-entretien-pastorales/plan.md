# Plan — Spec 105, notes d'entretien pastorales confidentielles

Décision structurante : [ADR-0039](../../docs/adr/0039-chiffrement-notes-pastorales.md)
(lecture réservée à l'auteur, chiffrement AES-256-GCM côté serveur, clé `PASTORAL_NOTES_KEY`).

## Données

- `pastoral_notebook_contacts` : `id` (UUID fixé par l'application), `churchId`, `authorId`,
  `nameEnc`, rattachement facultatif `appointmentRequestId` / `msdpFollowUpId` (sans clé
  étrangère : un accompagnement supprimé ne touche pas au carnet).
- `pastoral_notes` : `id`, `churchId`, `authorId`, `contactId`, `heldOn` (date), `kind`
  (`RENDEZ_VOUS`, `APPEL`, `VISITE`, `AUTRE`), `bodyEnc`, `prayerEnc`, `transmittedById`,
  `transmittedAt`.
- Suppression en cascade avec l'auteur, l'église et la personne du carnet. Migration non
  destructive `20261222090000_105_notes_entretien_pastorales`.

## Module `care`

- `services/notebook-crypto.ts` : `seal` / `open` / `openOrNull`, format versionné, AAD.
- `services/notebook.ts` : accès (`getNotebookAccess`, `requireNotebookAccess`), lecture,
  écriture, transmission, export. Toute requête filtre sur `authorId = session.user.id`.
- `services/notebook-pdf.tsx` : rendu `@react-pdf/renderer` (une page par personne) ; archive
  `jszip` pour l'export groupé en ZIP.
- `schemas.ts` : schémas Zod (personne, note, transmission, export).

## API (`/api/care/notebook`, couvert par le préfixe `/api/care` du manifeste)

`contacts` (GET, POST), `contacts/[id]` (GET, PATCH, DELETE), `contacts/[id]/notes` (POST),
`notes/[id]` (PATCH, DELETE), `transmit` (POST), `recipients` (GET), `sources` (GET),
`export` (GET). Chaque route : `requireAuth` puis le service ; contrats ADR-0023.

## Écrans

- `/pastoral/suivi/entretiens` : liste, ajout (nom ou accompagnement confié), sélection pour
  export groupé. Lien « Mes entretiens » dans l'espace Pastoral (`navigation-input.ts`).
- `/pastoral/suivi/entretiens/[id]` : notes, ajout, correction, suppression, export, transmission.

## Alternatives écartées (propres à la feature)

- Rattacher les notes directement au rendez-vous ou au suivi : une note survivrait mal à un
  changement d'accompagnant et à la suppression de la demande ; la « personne du carnet » propre à
  l'auteur règle les deux.
- Notes partagées entre accompagnants : contraire à « réservé au berger » ; la transmission par
  copie couvre le passage de relais.
