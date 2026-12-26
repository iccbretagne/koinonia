# ADR-0039 — Notes d'entretien pastorales : lecture réservée à l'auteur et chiffrement applicatif côté serveur

- **Statut** : Accepté
- **Date** : 2026-12-22

## Contexte

La spec 105 ajoute un carnet de notes d'entretien pastorales. Leur contenu relève du secret
pastoral : seul l'auteur doit pouvoir le lire, **y compris face à l'Admin de l'église et au Super
Admin**. Jusqu'ici, toute donnée de Koinonia est ouverte par une permission de rôle, et le Super
Admin passe toutes les gardes (`requireChurchPermission`, `getCareAccess`…). Les droits de
l'application ne protègent en outre que les écrans et l'API : quiconque lit la base (accès au
serveur, dump, sauvegarde S3) lit les données telles qu'elles sont stockées.

Trois niveaux ont été présentés à la personne qui porte le besoin :

1. droits applicatifs seuls ;
2. droits + chiffrement côté serveur, clé hors base et hors sauvegardes ;
3. chiffrement de bout en bout par une phrase secrète du berger (le serveur ne voit jamais le texte).

Le niveau 2 a été retenu (décision d'Ismaël du 2026-12-22).

## Décision

1. **Propriété, pas permission.** Une note et la personne à laquelle elle se rattache
   appartiennent à leur auteur (`authorId`). Aucune permission de rôle ne les ouvre, le Super Admin
   compris : chaque lecture ou écriture compare `authorId` au compte de la session et répond 404
   sinon (même réponse qu'une absence). C'est la **seule** donnée de Koinonia à laquelle le Super
   Admin n'a pas accès par l'application.
2. **Chiffrement applicatif AES-256-GCM** des champs de contenu (nom de la personne, compte rendu,
   sujets de prière), dans `src/modules/care/services/notebook-crypto.ts`. La clé vient de la
   variable `PASTORAL_NOTES_KEY` (32 octets en base64), **sans repli** sur `AUTH_SECRET` ni sur
   aucun autre secret : sans clé, le carnet est indisponible et rien n'est jamais écrit en clair.
   La clé vit dans l'environnement du serveur, jamais en base ni dans les sauvegardes de la base.
3. **Données associées (AAD)** : chaque chiffré est lié à `(église, table, identifiant, auteur,
   champ)`. Recopier un chiffré sur une autre ligne, ou changer `authorId` en base pour se
   l'attribuer, rend la note indéchiffrable. Les identifiants sont donc fixés par l'application
   avant l'écriture.
4. **Format versionné** `v1.<kid>.<iv>.<tag>.<chiffré>` (base64url), `kid` = empreinte courte de
   la clé. `PASTORAL_NOTES_PREVIOUS_KEYS` (liste) permet de lire après une rotation ; l'outil de
   rechiffrement viendra quand une rotation sera nécessaire.
5. **Rien ne sort du carnet** : ni contenu ni nom dans le journal d'audit (identifiants et nombres
   seulement), dans les notifications (transmission : « une note vous a été transmise »), dans
   l'assistant IA ou le serveur MCP (aucune question ni action, `care` déjà exclu de `MCP_TOOLS`).
6. **Transmission = copie** : transmettre une note crée une nouvelle note chez le destinataire,
   rechiffrée sous son AAD. Une note n'a jamais deux lecteurs.

## Alternatives considérées

- **Droits seuls** — une sauvegarde ou un dump exposerait le secret pastoral en clair.
- **Bout en bout (phrase secrète, chiffrement dans le navigateur)** — seul vrai rempart contre
  l'opérateur du serveur, mais une phrase oubliée fait perdre toutes les notes sans recours,
  impose la saisie sur chaque appareil et déplace l'export PDF dans le navigateur. Écarté par la
  personne qui porte le besoin ; reste possible plus tard sur le même modèle (format versionné).
- **Chiffrement de la base entière (MariaDB TDE) ou du disque** — protège un disque volé, pas un
  dump SQL ni une sauvegarde logique, et ne distingue pas un champ du reste.
- **Clé dérivée de `AUTH_SECRET`** — mêler deux usages ferait d'une fuite ou d'une rotation de
  l'un un incident sur l'autre ; une clé propre se garde et se sauvegarde séparément.

## Conséquences

- Une copie de la base ou une sauvegarde volée ne livre ni nom ni contenu.
- **Limite assumée** : qui détient **à la fois** la base et la clé (l'opérateur du serveur) peut
  déchiffrer. La documentation le dit sans détour.
- **Perte de la clé = perte des notes.** L'opérateur la sauvegarde hors du serveur, séparément des
  sauvegardes de la base (`docs/deploiement/configuration.md`).
- Tri et recherche se font après déchiffrement, en mémoire, sur le seul carnet de l'auteur
  (volumes faibles).
- Le principe « le Super Admin voit tout » connaît désormais une exception explicite : toute
  future garde générique (export de données, outils de plateforme) doit laisser ces tables de côté.

## Références

- [Spec 105](../../specs/105-notes-entretien-pastorales/spec.md)
- [ADR-0015](0015-module-suivi-rendez-vous-pastoraux.md) — module `care`
