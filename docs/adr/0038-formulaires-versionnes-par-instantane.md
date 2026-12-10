# ADR-0038 — Formulaires versionnés par instantané, moteur partagé hors module

- **Statut** : Accepté
- **Date** : 2026-12-10

## Contexte

La spec 103 rend le formulaire de candidature au service (spec 077) paramétrable par chaque église.
Deux exigences la cadrent : une fiche reçue ne change plus, même si l'église modifie son formulaire,
et rien ne change pour une église qui ne touche à rien, candidatures déjà reçues comprises.

L'ADR-0030 a posé un moteur de formulaires dans le module `forms`, à questions relationnelles
(`FormQuestion`, réponses supprimées avec leur question) : la validation y dépend de la version
**courante** des questions, et la modification d'un formulaire qui a des réponses est **bornée**
(`assertSafeEdit`). Cette approche convient aux formulaires du secrétariat, pas à une fiche qui
doit rester lisible telle qu'à l'envoi pendant des années. Par ailleurs `serving` et `forms` sont
deux modules désactivables qui n'importent aucun autre module.

## Décision

1. **Le moteur pur sort de `forms` vers `src/lib/form-engine/`** (validation `parseAnswers`,
   affichage conditionnel `visibleQuestionIds`, texte d'une réponse `displayValue`), comme le moteur
   de pages partagé de l'ADR-0034. `forms` le ré-exporte ; `serving` l'utilise sans dépendre de
   `forms`. Le moteur gagne `maxLength`, `pastOnly` et un type `ADDRESS`, sans effet sur les
   formulaires existants.
2. **Un formulaire de candidature = une définition JSON** (sections, questions typées, libellés de
   fiche, « Afficher dans le PDF ») validée par Zod et par des règles structurelles pures.
3. **Versionné par instantané** : un brouillon par église (`serving_forms.draft`, révision
   optimiste), et chaque mise en ligne crée une **version immuable** (`serving_form_versions`). Une
   candidature garde la version qu'elle a remplie (`formVersionId`) et ses réponses par clé
   (`answers`) ; fiche, écran et PDF se calculent toujours sur cette paire.
4. **Le formulaire par défaut vit dans le code** (`DEFAULT_SERVING_FORM`, « version 0 »), figé par
   un test d'empreinte ; une église sans ligne l'utilise, et la migration rattache les candidatures
   existantes à cette version (reprise SQL des anciennes colonnes vers `answers`).
5. **Questions à rôle** (prénom, nom, date de naissance, téléphone, email, photo) : non
   supprimables, type fixe, recopiées dans les colonnes de la candidature, que le reste du module
   (accueil, entretiens, emails, purge) continue de lire.

## Alternatives considérées

- **Une ligne `Form` « candidature » dans le module `forms`** — il aurait fallu l'exclure partout
  (liste, duplication, suppression, purge, exports, MCP, `forms:manage` ouvert au Secrétaire),
  versionner tous les formulaires, et `serving` dépendrait d'un module désactivable.
- **`serving` importe `@/modules/forms`** — même dépendance d'activation.
- **Une copie du formulaire par défaut en base pour chaque église** — N copies à tenir en phase
  avec le code ; la version 0 dans le code garantit « rien ne change » par construction.
- **Garder les colonnes de l'ancienne fiche et un double rendu** — deux chemins à maintenir pour
  toujours ; la reprise SQL donne un rendu unique.

## Conséquences

- Une modification de formulaire ne touche jamais une fiche reçue ; seules les suivantes la voient.
  Une version remplacée reste acceptée 24 h pour un candidat en cours, puis il recharge le nouveau
  formulaire en gardant ses réponses valables.
- Les versions ne contiennent aucune donnée personnelle et ne sont jamais purgées ; une version
  utilisée ne peut pas être supprimée (`onDelete: Restrict`).
- `DEFAULT_SERVING_FORM` ne se modifie plus : toute évolution passe par le constructeur de chaque
  église.
- Le même schéma (définition versionnée + moteur partagé) peut servir plus tard à imprimer les
  réponses d'autres formulaires ; la conséquence d'ADR-0030 sur la validation par la version
  courante reste vraie pour les formulaires de la spec 079.
- Les colonnes de l'ancienne fiche ne sont plus écrites ; elles seront supprimées à une version
  ultérieure (retour arrière d'une version possible d'ici là).

## Références

- `specs/103-candidatures-formulaire-parametrable/` (spec, plan, tâches)
- ADR-0030 (moteur de formulaires), ADR-0034 (moteur de pages partagé)
