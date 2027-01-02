# Architecture Decision Records (ADR)

Ce dossier trace les décisions **architecturales et structurantes** de Koinonia :
celles qui sont difficiles à revenir en arrière, qui touchent plusieurs modules
ou l'ensemble du projet, ou qui engagent un choix de stack/pattern durable.

## ADR vs. `plan.md`

Ne pas confondre avec la section "Décisions & alternatives écartées" de
`specs/NNN-nom/plan.md` :

| | `plan.md` § Décisions | ADR (`docs/adr/`) |
|---|---|---|
| Portée | Une feature | Le projet / plusieurs modules |
| Durée de vie | Liée à la feature | Durable, référencée par tout le code futur |
| Exemple | "Pourquoi ce champ est optionnel plutôt qu'un enum" | "Pourquoi une architecture modulaire en monolithe" |

Règle pratique : si la décision serait toujours vraie et pertinente même si la
feature qui l'a motivée était totalement réécrite, c'est un ADR.

## Format

Un ADR par fichier, numéroté `NNNN-titre-court.md`, voir `template.md`.
Statuts possibles : `Proposé`, `Accepté`, `Rejeté`, `Déprécié`, `Remplacé par ADR-NNNN`.

## Index

| ADR | Titre | Statut |
|---|---|---|
| [0001](0001-architecture-modulaire-monolithe.md) | Architecture modulaire en monolithe (registry + event bus) | Accepté |
| [0002](0002-multi-tenant-church-id.md) | Multi-tenant par `churchId` sur chaque donnée | Accepté |
| [0003](0003-prisma7-esm-driver-adapter.md) | Prisma 7 ESM-only avec driver adapter MariaDB | Accepté |
| [0004](0004-import-dynamique-anti-cycle-registry.md) | Import dynamique comme échappatoire au cycle `registry.ts` ↔ modules | Accepté |
| [0005](0005-module-audio-distinct.md) | Module `audio` distinct de `media` | Proposé |
| [0006](0006-extraction-module-storage.md) | Extraction de `modules/storage` hors de `media` | Proposé |
| [0007](0007-worker-hors-nextjs-table-jobs.md) | Worker hors Next.js, piloté par une table de jobs | Proposé |
| [0008](0008-cache-disque-renditions-audio.md) | Cache disque local des renditions audio, servies par l'application | Accepté |
| [0009](0009-garde-perimetre-explicite.md) | Garde de périmètre explicite au point d'entrée | Accepté |
| [0010](0010-acces-transverse-inter-eglises.md) | Accès transverse inter-églises borné au module demandeur | Accepté |
| [0011](0011-manifeste-separe-de-l-index.md) | Manifeste de module séparé de son index public | Accepté |
| [0012](0012-manifeste-declare-surface-http.md) | Le manifeste déclare la surface HTTP du module ; le proxy l'applique | Accepté |
| [0013](0013-perimetre-appartenance-lecture-seule.md) | Périmètre d'appartenance, en lecture seule, distinct du périmètre de responsabilité | Accepté — amendé par 0014 |
| [0014](0014-fonctions-departement-droits-ecriture.md) | Certaines fonctions de département confèrent des droits d'écriture, nommément | Accepté |
| [0015](0015-module-suivi-rendez-vous-pastoraux.md) | Module `care` : suivi et rendez-vous pastoraux, distinct d'`integration` et d'`agenda` | Accepté |
| [0016](0016-preferences-notifications-email.md) | Un domaine par notification, email décidé centralement par préférence utilisateur | Accepté |
| [0017](0017-permission-n-approxime-pas-un-role.md) | Une permission n'approxime jamais un rôle administratif | Accepté |
| [0018](0018-tokens-semantiques-design-system.md) | L'interface passe par des tokens sémantiques (thèmes clair/sombre) | Accepté |
| [0019](0019-effacement-demande-supprimee.md) | Supprimer une demande efface son historique et ses notifications | Accepté |
| [0020](0020-disponibilite-derivee-absence-indisponible.md) | La disponibilité est dérivée ; absence et statut INDISPONIBLE fusionnent | Accepté |
| [0021](0021-planificateur-taches-cron.md) | Un seul déclencheur cron, chaque tâche à son propre rythme | Accepté |
| [0022](0022-csp-nonce-report-only.md) | CSP stricte par nonce, déployée d'abord en Report-Only | Accepté |
| [0023](0023-contrats-openapi-generes.md) | Référence d'API générée depuis des contrats colocalisés | Accepté |
| [0024](0024-notifications-push-web-push.md) | Notifications natives par Web Push, livrées depuis les notifications de l'application | Accepté |
| [0025](0025-email-urgent-hors-preference.md) | Email envoyé malgré la préférence pour un message système urgent | Accepté |
| [0026](0026-ecrans-hors-ligne.md) | Écrans de terrain utilisables hors ligne | Accepté |
| [0027](0027-reprise-par-lecture-entre-modules.md) | Reprise des mouvements entre modules par lecture, jamais par copie | Accepté |
| [0028](0028-assistant-moteur-interchangeable.md) | Assistant : moteur de réponse interchangeable, données par questions déclarées | Accepté |
| [0029](0029-serveur-autorisation-oauth-mcp.md) | Koinonia serveur d'autorisation OAuth pour ses connexions MCP | Accepté |
| [0030](0030-moteur-de-formulaires.md) | Moteur de formulaires générique et anonymat par séparation | Accepté |
| [0031](0031-sites-evenement-routage-par-hote.md) | Sites d'événement : routage par hôte et domaines dédiés | Accepté |
| [0032](0032-campagnes-de-collecte.md) | Campagnes de collecte : module distinct de `forms`, définition JSON versionnée, réponses par code | Accepté |
| [0033](0033-architecture-information-par-metier.md) | Architecture de l'information par métier, adresses par espace et politique de redirection | Accepté |
| [0034](0034-moteur-de-pages-partage.md) | Un moteur de pages publiques partagé entre sites d'événement et portail d'accueil | Accepté |
| [0035](0035-jeton-delegue-hors-session.md) | Jeton délégué hors session, borné à une capacité et réévalué à chaque appel | Accepté |
| [0036](0036-commandes-entre-eglises.md) | Commandes entre églises : un objet créé par un tenant et traité par un autre | Accepté |
| [0037](0037-connexion-rapide-caisse-qr.md) | Connexion rapide à la caisse par QR code, hors Google | Accepté |
| [0038](0038-formulaires-versionnes-par-instantane.md) | Formulaires versionnés par instantané, moteur partagé hors module | Accepté |
| [0039](0039-chiffrement-notes-pastorales.md) | Notes d'entretien pastorales : lecture réservée à l'auteur et chiffrement applicatif côté serveur | Accepté |
| [0040](0040-pilotage-financier-delegue.md) | Pilotage financier délégué entre églises : intersection des droits, hors de la garde générique | Accepté |
| [0041](0041-interface-2-derriere-un-drapeau.md) | Interface 2.0 : deux présentations dans une même application, derrière un drapeau | Proposé |

## Note sur les ADR 0001–0003

Ces trois décisions étaient déjà en place avant l'introduction de cette
pratique ADR (2026-08-23) — elles sont documentées **rétroactivement**, à
partir de l'état actuel du code et de `docs/architecture.md`/`CLAUDE.md`.
Le contexte historique exact (alternatives réellement évaluées à l'époque,
contraintes du moment) n'est pas garanti complet : elles décrivent fidèlement
*la décision telle qu'elle existe aujourd'hui* et son raisonnement tel qu'il
est inférable du code et de la documentation existante, pas nécessairement
le débat original. L'ADR 0004 est la première rédigée à chaud (issue #446).
