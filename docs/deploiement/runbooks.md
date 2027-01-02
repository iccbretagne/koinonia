# Runbooks manuels

Opérations **ponctuelles**, jamais lancées par la CI, `prisma migrate deploy` ni le déploiement :
elles se jouent à la main, dans l'ordre indiqué, avec leur retour arrière.

## Index

| Runbook | Quand | Où |
|---|---|---|
| Réécriture des adresses mémorisées (spec 092, lot 4) | Après le déploiement de la version qui change les adresses d'écran | [ci-dessous](#bascule-des-adresses-par-espace-spec-092-lot-4) |
| Restaurer une sauvegarde de la base | Incident de données | [exploitation.md](exploitation.md#procédure-de-restauration) |
| Revenir à la release précédente | Régression après déploiement | [README.md](README.md#retour-arrière-rollback) |
| Migration v0.19.x → v1.0.0 | Mise à niveau d'une très ancienne instance (historique) | [migration-v1.0.md](../migration-v1.0.md) |
| Jeu de données de formation sur la recette | Session de formation | [staging.md](../staging.md#jeu-de-données-de-formation) |
| Sauvegarde, purge et synchronisation S3 | Maintenance des buckets | [exploitation.md](exploitation.md#scripts-de-maintenance-s3) |
| Mettre à jour les captures du guide | Évolution de l'interface | [exploitation.md](exploitation.md#captures-du-guide-utilisateur) |
| Campagne de collecte F9 2026 | Bilan annuel (échéances décembre 2026) | [campagnes-f9-2026.md](../campagnes-f9-2026.md) |
| Reprise des données d'eLib (spec 097, lot 2) | Mise en service de la librairie d'une église venant d'eLib | [ci-dessous](#reprise-des-données-delib-spec-097-lot-2) |
| Données comptables fictives sur la recette | Alimenter la comptabilité et la trésorerie d'églises de recette | [ci-dessous](#données-comptables-fictives-sur-la-recette) |
| Recette du formulaire de candidature paramétrable (spec 103) | Avant la mise en production de la spec 103 | [ci-dessous](#recette-du-formulaire-de-candidature-paramétrable-spec-103) |

Règle commune : **sauvegarder la base avant** (`sudo systemctl start koinonia-backup.service`,
voir [Sauvegardes](exploitation.md#sauvegardes-de-la-base-de-données)), jouer l'opération à blanc
quand le script le permet, et ne jamais l'enchaîner pendant un événement en direct.


## Bascule des adresses par espace (spec 092, lot 4)

Le lot 4 change l'adresse de la plupart des écrans connectés (`/events` → `/evenements`,
`/accounting/requests` → `/finances/demandes`, `/admin/churches` → `/plateforme/eglises`…). Les
anciennes adresses restent servies par une **redirection temporaire 307** du proxy (table fixe
`src/lib/legacy-paths.ts`, `GET`/`HEAD` seulement, requête conservée, jamais vers une autre
origine, jamais mise en cache). Aucune migration de schéma ; les liens déjà enregistrés en base
(notifications, messages système, fiches de l'assistant) sont réécrits par un **script manuel**.
Les liens publics (billets, réservations, partages média, formulaires publics, `/donner`…) et les
sites d'événement ne changent pas.

**Ne jamais basculer pendant un événement** : les écrans hors ligne de la billetterie
(`/evenements/billetterie/<id>/controle` et `…/restauration`, ex-`/billetterie/…`) changent
d'adresse. Un poste resté ouvert sur l'ancienne adresse garde sa file locale, mais doit être
rechargé une fois en ligne (le service worker passe à `koinonia-v7` et ne met en cache aucune
redirection). Choisir une fenêtre sans événement de billetterie ouvert ce jour-là.

1. **Recette d'abord** : déployer sur l'environnement de recette (`Deploy Staging`), parcourir
   les anciens favoris de chaque rôle (redirection vers la nouvelle adresse), un écran hors ligne
   de billetterie, et un module coupé (`ENABLED_MODULES`) : 404 à l'ancienne comme à la nouvelle
   adresse.
2. **Sauvegarde** de la base (procédure habituelle, ci-dessus).
3. **Déployer** la version (pipeline habituel).
4. **Script, à blanc** — rien n'est écrit, il compte les valeurs à changer et liste les réponses
   de l'assistant qui citent une ancienne adresse (à relire à la main) :
   ```bash
   cd /opt/koinonia/current
   sudo -u koinonia node --env-file=/opt/koinonia/shared/.env dist/092-rewrite-stored-paths.mjs \
     --origin "$APP_URL" --backup-dir /opt/koinonia/shared/backups-092
   ```
   Le paquet déployé ne contient ni `scripts/` ni `tsx` : le script est compilé par
   `npm run build:scripts` (enchaîné par `npm run build`, comme le worker) en un fichier unique
   `dist/092-rewrite-stored-paths.mjs`. La sauvegarde va dans `shared/`, qui survit au
   changement de release (retour arrière compris).
5. **Script, pour de bon** (sauvegarde JSON des valeurs d'avant dans `backups-092/`, lots de 500,
   chaque lot dans une transaction, écriture seulement si la valeur n'a pas changé depuis la
   lecture ; un second passage ne trouve plus rien) :
   ```bash
   sudo -u koinonia node --env-file=/opt/koinonia/shared/.env dist/092-rewrite-stored-paths.mjs \
     --origin "$APP_URL" --backup-dir /opt/koinonia/shared/backups-092 --apply
   ```
   Le script n'est **jamais** lancé par la CI, `prisma migrate deploy` ni le déploiement.
6. **Vérifier** : un second essai à blanc annonce 0 partout ; ouvrir une notification ancienne.
7. **Réponses de l'assistant signalées** : la liste des réponses qui citent une ancienne adresse
   (le script ne les modifie jamais) est transmise à l'Admin de l'église et au Super Admin, qui
   les relisent ; le Super Admin les corrige dans `/admin/assistant` (base d'instance).

**Retour arrière** :

- Code : repointer `current` vers la release précédente (section [Rollback](README.md#retour-arrière-rollback)). Les
  anciennes adresses redeviennent les vraies ; les nouvelles, inconnues de l'ancienne version,
  répondent 404.
- Données, si le script a été appliqué : restaurer **avant** de repointer le code, depuis la
  sauvegarde qu'il a écrite (valeurs exactes d'avant) :
  ```bash
  cd /opt/koinonia/current   # la release qui a appliqué le script, avant de repointer
  sudo -u koinonia node --env-file=/opt/koinonia/shared/.env dist/092-rewrite-stored-paths.mjs \
    --restore /opt/koinonia/shared/backups-092/<fichier>.json --apply
  ```
  À défaut de sauvegarde, `--reverse --apply` recalcule les anciennes adresses depuis la table
  (les préfixes d'aide élargis de l'assistant ne retrouvent pas toujours leur forme d'origine).
- La table de redirection est temporaire : elle sera retirée au lot 5, une fois les journaux sans
  hit sur les anciennes adresses.


## Reprise des données d'eLib (spec 097, lot 2)

Reprend dans la librairie d'**une** église toutes les données d'eLib (origines, catalogue, stock,
ventes, caisse, reversements, trésorerie, réservations, liens Metanoia, sites d'éditeurs) depuis
l'export SQL remis par l'équipe eLib. Le script remplace **toute** la librairie de l'église à
chaque passage ; il est rejouable tant que la bascule n'est pas prononcée, verrouillé ensuite.

**Données personnelles** : l'export contient noms et téléphones de réservations et prénoms de
vendeurs. Le déposer sur le serveur hors du dépôt (droits `600`), le supprimer après la bascule,
ne jamais le commiter ; les rapports (`reports-097/`, ignoré par git) n'en contiennent pas.

1. Sauvegarder la base (règle commune ci-dessus), puis compiler les scripts sur le serveur :
   `npm run build:scripts` (produit `dist/097-import-elib.mjs`).
2. **Essai à blanc** (rien n'est écrit, rapport produit) :
   ```bash
   node --env-file=.env dist/097-import-elib.mjs --church <slug> --file /chemin/elib.sql \
     --seller "Prénom=email@exemple.org"   # répétable, vendeurs eLib ayant un compte
   ```
   Lire `reports-097/elib-<date>.md` : écarts (doivent être à zéro), anomalies **bloquantes**
   (paiements incohérents, session ouverte, relecture en attente : à corriger dans eLib puis
   réexporter) et avertissements (arrondis, valeurs inconnues, codes-barres partagés par plusieurs
   livres — normaux, repris tels quels).
   Une église dont la librairie contient déjà des données de test exige `--purge-existing`.
3. **Écriture** : même commande avec `--apply`. La librairie passe en **mode reprise** :
   l'équipe consulte et contrôle, rien ne peut être saisi (409), la vitrine est indisponible.
   Couvertures eLib : ajouter `--covers --by <email>` (téléchargées par la garde SSRF habituelle,
   gardées d'un passage à l'autre). Rejouer autant que nécessaire après chaque correction d'eLib.
4. **Bascule**, le jour J, eLib arrêté et réexporté une dernière fois :
   ```bash
   node --env-file=.env dist/097-import-elib.mjs --church <slug> --file /chemin/elib.sql \
     --seller … --apply --switch --by <email-de-l-admin>
   ```
   Refusée (rien n'est écrit) si un écart ou une anomalie bloquante subsiste. Réussie : la
   librairie est active, la bascule est journalisée, toute nouvelle reprise est refusée.

**Retour arrière** : avant la bascule, rejouer le script (il remplace tout) ou restaurer la
sauvegarde ; après la bascule, seule la restauration de la sauvegarde ramène l'état antérieur
(les ventes saisies depuis seraient perdues).

## Recette du formulaire de candidature paramétrable (spec 103)

La migration `…_103_candidatures_formulaire_parametrable` reprend les réponses de chaque
candidature existante dans `serving_applications.answers` (formulaire par défaut, version 0). Elle
est jouée par `prisma migrate deploy` ; ce runbook est la **vérification** demandée par la spec
avant la mise en production.

1. **Sauvegarder** la base de recette, puis déployer la branche sur la recette.
2. **Comparer les PDF côte à côte** : pour au moins cinq candidatures réelles (complète, sans
   baptême, sans église précédente, sans formations, adresse partielle), télécharger le PDF
   **avant** le déploiement (version en production) et **après** (recette). Contenu identique
   attendu, à une exception acceptée : dans l'encart d'identité du PDF, « Date de naissance »
   passe avant « Profession » (ordre du formulaire, déjà celui de l'écran).
3. **Formulaire public** d'une église sans modification (`/servir/<slug>`), sur téléphone et
   ordinateur : mêmes sections, questions et pastilles qu'avant. Seul changement visible : un
   envoi sans téléphone ni email est refusé avec un message.
4. **Constructeur** (`/personnes/candidatures/formulaire`) : retirer une question, en ajouter une,
   mettre en ligne, envoyer une candidature, puis rouvrir une candidature antérieure : elle garde
   ses anciennes questions.
5. Contrôle en base : `SELECT COUNT(*) FROM serving_applications WHERE JSON_VALID(answers) = 0`
   doit rendre 0.

**Retour arrière** : la version précédente de l'application lit encore les anciennes colonnes (non
supprimées) ; les candidatures reçues après la bascule y apparaîtraient sans leurs réponses hors
identité. Restaurer la sauvegarde si un retour complet est nécessaire.

## Données comptables fictives sur la recette

Script `scripts/recette-seed-finance.ts`, compilé dans le paquet (`dist/recette-seed-finance.mjs`).
**Refusé hors recette** : `AUTH_URL` doit contenir `recette`, `staging`, `demo` ou `localhost`, sinon
`--confirm-host <hôte>`. Pour chaque église : départements (sous un « Ministère central » si
l'église n'a aucun ministère, réutilisés s'il y en a au moins quatre), demandes comptables sur six
mois (tous états, tranches versées, retards), trésorerie complète si l'église n'en tient pas encore
(trois comptes, collectes du dimanche avec chèques, remises, transferts, dépenses, budget, mois
clôturés). Tout est saisi par des comptes fictifs `@recette.invalid`, sans rôle : `--purge` retire
exactement ces données (la trésorerie seulement si elle ne contient aucune saisie réelle).

```bash
cd /opt/koinonia/current
node --env-file=../shared/.env dist/recette-seed-finance.mjs --list                       # églises et contenu
node --env-file=../shared/.env dist/recette-seed-finance.mjs --church <slug>               # essai à blanc
node --env-file=../shared/.env dist/recette-seed-finance.mjs --church <slug> --apply       # écriture
node --env-file=../shared/.env dist/recette-seed-finance.mjs --church <slug> --scale 0.4 --apply  # petite église
node --env-file=../shared/.env dist/recette-seed-finance.mjs --church <slug> --purge --apply      # retrait
```

Sans accès au serveur : workflow **Deploy Staging** (cible `staging`), champ `seed_finance` = `list`
(liste des églises dans le journal du déploiement) ou `slug:échelle,slug:échelle` (écriture après
le déploiement, par exemple `ejprn:1,vannes:0.4`). Jamais proposé pour la démo.

## Reprise du registre de la navette en demandes comptables

Script `scripts/navette-reprise.ts` (`dist/navette-reprise.mjs`), essai à blanc par défaut. Chaque
dépense du registre (non supprimée, pas déjà liée à une demande) devient une demande **validée et
archivée** du département de fonction Navette, datée du jour de la dépense, avec nature, loueur,
litres, kilomètres et justificatif (même fichier). Une caution rendue ou retenue est notée rendue ;
sinon elle reste « à rendre » dans la file de la compta. Abondements, solde de départ et
remboursements du loueur restent dans le registre, qui n'est pas modifié.

**Sans double compte** : aucune tranche de versement n'est créée (la trésorerie est inchangée) et les
demandes reprises (`importedShuttleEntryId`) sont exclues des totaux des statistiques et du
rapport exécutif ; le script compare ces totaux avant et après et sort en erreur s'ils diffèrent.
**Relançable** : une ligne déjà reprise est ignorée (colonne unique). Une église sans département
Navette est signalée et laissée de côté ; une ligne sans auteur est rattachée à un Admin de l'église.

```bash
cd /opt/koinonia/current
node --env-file=../shared/.env dist/navette-reprise.mjs --list                    # ce qui serait repris
node --env-file=../shared/.env dist/navette-reprise.mjs --church <slug> --apply   # une église
node --env-file=../shared/.env dist/navette-reprise.mjs --all --apply             # toutes
```

Sur la recette sans accès au serveur : workflow **Deploy Staging**, champ `navette_reprise` =
`essai` ou `appliquer`. **Retour arrière** : `DELETE FROM financial_attachments WHERE requestId IN
(SELECT id FROM financial_requests WHERE importedShuttleEntryId IS NOT NULL)` puis `DELETE FROM
financial_requests WHERE importedShuttleEntryId IS NOT NULL` (les fichiers restent, ils
appartiennent au registre).

## Ajouter un runbook

Un runbook manuel est un script `scripts/NNN-….ts` compilé par `npm run build:scripts` en
`dist/NNN-….mjs` (le paquet déployé ne contient ni `scripts/` ni `tsx`), avec : essai à blanc par
défaut, `--apply` explicite, sauvegarde des valeurs d'avant, idempotence et retour arrière. Le
décrire ici (index + procédure) dans la même PR.
