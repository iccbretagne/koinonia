# Plan technique — Modifier une demande comptable en attente

- **Spec associée** : `./spec.md`
- **Statut** : Validé
- **Mis à jour le** : 2026-12-06

> Ce plan traduit la spec en **approche technique** conforme à `../constitution.md`.

## Vérification de conformité (constitution)

- [x] **Frontières modules** : la route importe `editRequest` et `notifyAccountingNewRequest` par `@/modules/accounting`
- [x] **Sécurité** : `PATCH /api/accounting/requests/[id]` reste sous `requireAuth()` + église courante ; l'église qui fait foi est celle de la demande (404 sinon) ; le droit est tiré de l'objet (demandeur seul), comme `cancel`
- [x] **Permissions** : aucune permission nouvelle, matrice inchangée
- [x] **Validation** Zod : variante `edit` de `patchSchema` (contrat voisin, ADR-0023)
- [x] **Migration** Prisma : une colonne `editedAt`, migration `prisma migrate dev`
- [x] **Enums** : `FinancialRequestType` depuis `@/generated/prisma/client`
- [x] **UI** : formulaire de création réutilisé, composants `src/components/ui/`

## Approche générale

Une nouvelle action `edit` sur la route d'actions existante, à côté de `cancel` (même garde : le
demandeur, demande `SUBMITTED`). La règle vit dans un service du module `accounting`
(`editRequest`). L'écriture est une **prise conditionnelle** (`updateMany … where status =
SUBMITTED`), ce qui règle la course avec une prise en charge. Côté interface, la page
« Nouvelle demande » sait déjà se préremplir (`?correctionOf=`) : elle reçoit un mode
`?modifier=<id>` qui envoie un `PATCH` au lieu d'un `POST`.

## Modèle de données

```prisma
model FinancialRequest {
  // …
  /** Dernière modification par le demandeur après soumission (spec 098). */
  editedAt DateTime?
}
```

Migration `098_financial_request_edited_at` : ajout d'une colonne nullable, sans reprise.

## API

| Endpoint | Méthode | Accès | Entrée | Sortie |
|---|---|---|---|---|
| `/api/accounting/requests/[id]` | PATCH | session ; `edit` : demandeur, demande `SUBMITTED` | `{ action: "edit", type, label, description?, amount, departmentId \| null }` | demande mise à jour |

Erreurs : 403 si ce n'est pas le demandeur ; 400 si la demande n'est plus en attente (y compris
prise en charge entre-temps) ; 404 département hors église ; 400 pour les règles ci-dessous.
`contract.ts` décrit l'action ; `npm run openapi` régénère `docs/openapi.json`.

## Services / logique métier

`src/modules/accounting/services/requests.ts`, exporté par l'index :

- `editRequest(id, actor: { userId, churchId }, input)` :
  1. charge la demande (église de la demande, liens navette `shuttleReimbursedEntry` /
     `shuttleImportedEntry`) ; demandeur seul (403) ; `SUBMITTED` (400) ;
  2. **navette** : si la demande est liée, refuse tout changement de type, de montant ou de
     département (400) ;
  3. **département** fourni ⇒ doit appartenir à l'église (404) ; `null` refusé pour une occurrence
     de série (400) ;
  4. **complément** (`overageOfJustificationId`) : type `EXPENSE_REPORT`, montant ≤ restant de
     `assertOverageAllowed` + montant actuel (le restant le compte déjà) ;
  5. `updateMany({ where: { id, status: "SUBMITTED" } })` avec `editedAt = now` ; `count ≠ 1` ⇒ 400 ;
  6. `logAudit` (`UPDATE`, `FinancialRequest`, valeurs avant / après des champs changés) ;
  7. relit la demande (département, demandeur) et rend aussi `changed: boolean`.
- `notifyAccountingNewRequest(churchId, req, { edited?: boolean })` : mêmes destinataires
  (comptables selon leur préférence, adresses comptables de l'église), titre « Demande financière
  modifiée », type `ACCOUNTING_REQUEST_EDITED`. `buildAccountingNewRequestEmail` reçoit `edited`
  (objet et titre de l'email). La route l'appelle hors transaction, en best-effort, **à chaque
  modification** (décision de la spec).

## UI / composants

- `finances/demandes/nouvelle/page.tsx` : `?modifier=<id>` charge la demande (la sienne, l'église
  courante, `SUBMITTED`, sinon redirection vers la fiche) et passe `edit` au formulaire ; titre
  « Modifier la demande financière ». Retour vers la fiche.
- `NewRequestForm` : prop `edit` (valeurs + `locked` pour la navette + `seriesLocked` +
  `complement`). En édition : pas d'« Avance récurrente », pas de bloc pièces jointes (mention
  « Les pièces jointes se gèrent sur la fiche »), montant/type/département désactivés si
  `locked`, « Personnel » absent pour une occurrence de série, bouton « Enregistrer » ; `PATCH`.
- `RequestDetail` : bouton « Modifier » (lien `paths.accounting.newRequest({ modifier: id })`)
  à côté d'« Annuler la demande », si `isOwn && status === "SUBMITTED" && !readOnly` ;
  mention « Modifiée le … » sous l'en-tête si `editedAt`.
- Guide (`GuideContent`, fiche « Note de frais ») et assistant (`KB-100`) : une phrase.

## Décisions & alternatives écartées

- **Choix** : action `edit` sur la route d'actions existante — *Pourquoi* : même garde que
  `cancel`, même contrat, aucune route à déclarer au manifeste.
- **Choix** : réutiliser la page « Nouvelle demande » par `?modifier=` — *Pourquoi* : formulaire
  et liste des départements déjà là (comme `?correctionOf=`), aucune adresse d'écran nouvelle.
- **Écarté** : modale dans la fiche — *Raison* : dupliquerait le formulaire et le calcul des
  départements proposés.
- **Écarté** : page `/finances/demandes/[id]/modifier` — *Raison* : nouvelle adresse au registre
  `paths` pour le même formulaire.
- **Écarté** : historique des versions dans une table — *Raison* : `logAudit` (avant/après) et
  `editedAt` suffisent à la spec.
- **Choix** : `updateMany` conditionnel plutôt que transaction avec verrou — *Raison* : un seul
  aller-retour, même schéma que les prises atomiques existantes.

## Risques & points d'attention

- Département proposé : un responsable ne voit que les siens dans le sélecteur ; la route accepte
  tout département de l'église, comme la création (inchangé).
- Lecture pastorale (`e2e/pastoral-read.spec.ts`) : aucun bouton pour un non-demandeur.
- Notification : le texte ne contient que type et intitulé, déjà visibles sur la fiche.

## Stratégie de tests

- Route `[id]` (Vitest, service mocké) : délégation de `edit`, notification envoyée, erreurs
  propagées.
- Service `editRequest` (Vitest, `prismaMock`) : tout modifiable ; 403 autrui ; 400 non en attente ;
  400 prise en charge entre-temps (`count = 0`) ; 404 département d'ailleurs ; série sans
  département ; complément (type, plafond montant actuel compris) ; navette (intitulé ok, montant
  refusé) ; `logAudit` appelé avec avant/après.
- `npm run openapi`, `typecheck`, `lint`, `lint:boundaries`, `test`, `build`.
