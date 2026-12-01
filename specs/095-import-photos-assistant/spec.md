# Spec — Import de photos piloté par un assistant IA

- **Numéro** : 095
- **Statut** : En revue (clarifications intégrées)
- **Créée le** : 2026-11-30
- **Branche suggérée** : `feat/import-photos-assistant`

> ⚠️ Cette spec décrit **QUOI** et **POURQUOI** — jamais **COMMENT**.
> Aucun nom de table, de librairie, d'endpoint ou de composant ici. Le technique va dans `plan.md`.

## Contexte & problème

L'équipe Photos (MCIM) range ses photos sur un NAS, avec un dossier par événement et, dans
chacun, un sous-dossier pour les fichiers bruts, les originaux, les **photos retouchées** et les
vidéos. Seules les photos retouchées sont destinées à la diffusion dans Koinonia.

Aujourd'hui, pour publier ces photos, il faut :
- créer l'événement médias à la main ;
- envoyer les photos depuis le navigateur, par lots ;
- valider chaque photo une à une.

Pour un rattrapage de plusieurs mois ou une série de cultes, cela représente des heures de
manipulation, des envois interrompus à reprendre et des doublons. Le NAS reste l'archive de
référence : Koinonia n'est qu'un outil de diffusion.

On veut qu'une personne habilitée puisse confier ce travail à son assistant IA connecté à
Koinonia. L'assistant prépare les événements et ouvre un **ticket d'import**. Un **script fourni
par Koinonia**, lancé sur le PC de la personne, envoie les photos retouchées. Les fichiers ne
transitent **jamais** par la conversation avec l'assistant.

## Utilisateurs concernés

Les droits sont **exactement ceux des écrans médias existants**, évalués dans l'église de
l'événement. L'assistant n'ouvre aucun droit nouveau.

| Qui | Voir les événements médias | Créer un événement médias | Ouvrir un ticket d'import |
|---|---|---|---|
| Super Admin, Admin | Oui | Oui | **Oui** (droit d'envoyer et de valider) |
| Membre de l'équipe Photos (à défaut, de Production Média si l'église n'a pas d'équipe Photos) | Oui | Oui | **Oui** |
| Secrétaire | Oui | Oui | **Non** : il peut envoyer mais pas valider |
| Membre de l'équipe Communication | Selon son accès actuel | Oui | **Non** : il peut envoyer mais pas valider |
| Ministre, Resp. département, STAR, Faiseur de Disciples, Reporter, autres rôles | Seulement par une équipe ci-dessus | Seulement par une équipe ci-dessus | Seulement par une équipe ci-dessus |

Dans tous les cas, il faut aussi que l'assistant IA soit activé pour l'église et que la personne
ait autorisé les actions lors de sa connexion, comme pour les autres actions confirmées.

## Comportement attendu

### Scénario principal : rattrapage des photos d'un culte

1. Un membre de l'équipe Photos demande à son assistant : « Importe les photos du culte du
   9 novembre (dossier `2026-11-09 Culte de célébration`). »
2. L'assistant consulte les **événements médias** de l'église. Pour chacun, il obtient le nom, la
   date, l'éventuel événement du calendrier lié, et le nombre de photos par état (en attente,
   validées…). Aucun événement ne porte ce nom à cette date.
3. L'assistant **propose de créer** l'événement « Culte de célébration » du 9 novembre 2026. Il
   propose de le **lier** au culte du calendrier de l'église qui a lieu le même jour. Koinonia
   affiche un résumé de ce qui sera créé ; rien n'est encore créé.
4. La personne donne son accord. L'assistant confirme et l'événement médias est créé.
5. L'assistant **propose d'ouvrir un ticket d'import** pour cet événement. Le résumé indique
   l'événement visé, le nombre maximum de photos acceptées, la durée de validité et le fait que
   les photos importées seront **directement validées** au nom de la personne.
6. La personne donne son accord. Koinonia rend le ticket **une seule fois**, avec la **commande
   exacte** à lancer et l'adresse de téléchargement du script. Le ticket ne sera plus jamais
   réaffiché, ni par l'assistant ni dans l'application.
7. Sur son PC Windows, la personne télécharge le script depuis Koinonia et le lance sur le
   dossier des photos retouchées de l'événement. Par défaut, le script fait une **simulation** :
   il liste les photos qu'il enverrait et celles qu'il ignore, avec la raison (format refusé,
   fichier trop lourd…). Rien n'est envoyé.
8. La personne relance avec l'option d'application, puis saisit le ticket lorsqu'il le demande
   (saisie masquée) ou le fournit par une variable d'environnement. Le script envoie les photos
   en parallèle et affiche un bilan : envoyées, déjà présentes, refusées. Il écrit aussi un
   journal (fichier, statut, motif) sur le PC.
9. Les photos apparaissent dans l'événement médias, **validées**, avec la personne comme
   validatrice, la date de validation et leur nom de fichier d'origine.
10. La personne demande à l'assistant où en est l'import. L'assistant indique le nombre de
    photos reçues, traitées et refusées (avec le motif), ainsi que l'état du ticket : actif,
    expiré, épuisé ou révoqué.

### Scénarios alternatifs / cas limites

- **Création de plusieurs événements d'un coup** : l'assistant peut proposer de créer plusieurs
  événements en une seule confirmation, dans une limite fixée. Au-delà, il doit découper.
- **Doublon** : si un événement médias de même nom et de même date existe déjà, le résumé le
  signale et il n'est pas recréé.
- **Pas d'événement du calendrier ce jour-là** : l'événement médias est créé sans lien.
  **Plusieurs** événements ce jour-là : ils sont proposés au choix, et aucun lien n'est posé
  sans choix explicite.
- **Données changées entre le résumé et la confirmation** : par exemple, quelqu'un a créé le
  même événement ou supprimé l'événement visé entre-temps. La confirmation est refusée et
  l'assistant doit refaire un résumé.
- **Envoi interrompu** (coupure réseau, PC mis en veille) : en relançant le script avec le même
  ticket, l'envoi reprend. Les photos déjà reçues ne sont ni renvoyées ni dupliquées.
- **Photo déjà présente dans l'événement**, par exemple envoyée plus tôt depuis l'écran : elle
  est comptée « déjà présente » et n'est pas dupliquée. Elle ne consomme pas le quota du ticket.
- **Fichier refusé** : format non accepté (RAW, vidéo, HEIC…), plus de 50 Mo, ou contenu qui ne
  correspond pas à une image valide malgré son extension. La photo est refusée avec un motif
  lisible, et les autres continuent.
- **Ticket expiré, épuisé ou révoqué** : tout nouvel envoi est refusé avec un message clair. Les
  photos déjà importées restent.
- **Droits retirés après l'ouverture** : la personne quitte l'équipe Photos, perd son rôle,
  n'est plus membre de l'église, ou l'assistant IA est coupé pour l'église. L'envoi suivant est
  refusé, même si le ticket n'a pas expiré.
- **Ticket utilisé pour autre chose** : lire des photos, envoyer vers un autre événement ou
  appeler toute autre fonction de Koinonia est refusé.
- **Ticket perdu** avant d'avoir lancé le script : il ne peut pas être réaffiché. La personne
  demande un nouveau ticket à son assistant, et l'ancien peut être révoqué.
- **Révocation** : l'auteur du ticket ou l'Admin de l'église peut révoquer un ticket actif.
  L'effet est immédiat pour les envois suivants. La révocation se fait sur la page de
  l'événement médias ou par l'assistant (résumé puis confirmation).
- **Chemins particuliers** : les dossiers aux noms accentués, ou contenant des espaces
  insécables (cas des dossiers « Photos iCloud » du NAS), sont lus correctement par le script.
- **Personne qui peut envoyer mais pas valider** (Secrétaire, Communication) : elle peut créer
  des événements médias via l'assistant, mais l'ouverture d'un ticket lui est refusée avec une
  explication.

## Critères d'acceptation

**Assistant**

- [ ] L'assistant liste les événements médias de l'église de la connexion, avec la date, le lien
  calendrier éventuel et le nombre de photos par état, par pages, et seulement pour une personne
  qui voit ces événements à l'écran.
- [ ] La création d'événements médias passe par un résumé puis une confirmation. Rien n'est créé
  sans confirmation, et les doublons (même nom, même date) sont signalés et non recréés.
- [ ] Un lien vers l'événement du calendrier du même jour est proposé quand il en existe un, et
  n'est posé que s'il est confirmé.
- [ ] L'ouverture d'un ticket passe par un résumé puis une confirmation. Elle est refusée à qui
  n'a pas, dans l'église de l'événement, à la fois le droit d'envoyer et celui de valider des
  photos (Secrétaire et Communication seule refusés).
- [ ] Le ticket est montré une seule fois, à la confirmation, avec la commande à lancer. Aucune
  autre réponse de l'assistant ni aucun écran ne le réaffiche.
- [ ] L'état d'un import (reçues, traitées, refusées avec motif ; ticket actif, expiré, épuisé,
  révoqué) se consulte par ticket ou par événement.

**Ticket**

- [ ] Le ticket ne permet que d'envoyer des photos vers **son** événement. Toute autre
  utilisation est refusée.
- [ ] Le ticket expire après une durée courte et accepte un nombre maximum de photos. Au-delà,
  l'envoi est refusé.
- [ ] Un ticket révoqué est refusé dès l'envoi suivant.
- [ ] À chaque envoi, les droits de l'auteur sont revérifiés (membre de l'église, droit
  d'envoyer, droit de valider, assistant actif pour l'église). La perte de l'un d'eux entraîne
  un refus.
- [ ] Le ticket n'apparaît jamais dans une adresse web, ni dans un journal de Koinonia.
- [ ] Koinonia ne conserve pas le ticket lui-même : il ne peut pas le retrouver ni le réafficher.
- [ ] Les envois avec un ticket sont limités en débit.

**Photos**

- [ ] Seuls les JPEG, PNG et WebP de 50 Mo au plus sont acceptés, contrôlés sur leur contenu
  réel (une extension trompeuse est refusée).
- [ ] Une photo importée est directement validée, avec l'auteur du ticket comme validateur et la
  date d'import.
- [ ] Le nom de fichier d'origine est conservé.
- [ ] Renvoyer une photo déjà présente dans l'événement (même contenu) ne crée pas de doublon.
- [ ] Une photo envoyée par l'écran et une photo importée par ticket suivent les mêmes contrôles
  et produisent le même résultat (mêmes formats, mêmes déclinaisons d'affichage).
- [ ] Aucun fichier refusé ou abandonné ne reste stocké.
- [ ] Chaque import est inscrit à l'historique : qui, quel événement, combien de photos. Ni le
  contenu, ni les noms des fichiers.

**Suivi et révocation**

- [ ] La page de l'événement médias montre, à l'auteur et à l'Admin de l'église, les tickets
  actifs (auteur, ouverture, expiration, photos reçues / maximum) avec un bouton « Révoquer ».
- [ ] L'assistant peut révoquer un ticket par un résumé puis une confirmation, avec les mêmes
  droits (auteur du ticket ou Admin de l'église).
- [ ] Aucune notification n'est envoyée à la fin d'un import.

**Script**

- [ ] Le script se télécharge depuis Koinonia et fonctionne sous Windows avec le PowerShell
  fourni avec le système, sans rien installer. Il fonctionne aussi avec les versions récentes de
  PowerShell.
- [ ] Sans option, il simule : il n'envoie rien, liste ce qu'il enverrait et ce qu'il ignore,
  avec la raison.
- [ ] Le ticket se fournit par une variable d'environnement ou par une saisie masquée. Il n'est
  jamais écrit dans un fichier, ni dans le journal, ni à l'écran.
- [ ] Il envoie plusieurs photos en parallèle (8 par défaut, réglable).
- [ ] Relancé après une interruption, il reprend sans renvoyer ce qui a déjà été reçu.
- [ ] Il produit un journal sur le PC (fichier, statut, motif) et un bilan à l'écran.
- [ ] Il lit correctement les chemins avec accents et espaces insécables.

**Documentation**

- [ ] Le guide utilisateur et la fiche de l'assistant expliquent le parcours, les droits requis
  et l'usage du script.

## Hors périmètre

- Fichiers RAW, fichiers de plus de 50 Mo, vidéos : le NAS reste l'archive.
- Visuels de Production Média : seules les photos d'événements sont concernées.
- Suppression ou modification de photos par l'assistant.
- Import depuis une adresse web, synchronisation automatique du NAS, surveillance d'un dossier.
- Lecture ou téléchargement de photos avec le ticket.
- Script pour macOS ou Linux.
- Modification des formats acceptés par Koinonia ou du parcours de validation à l'écran.

## Questions ouvertes

Tranché le 2026-11-30 : révocation à l'écran et par l'assistant ; aucune notification de fin
d'import.

- Durée de validité, nombre maximum de photos par ticket et nombre maximum d'événements créés en
  une fois : valeurs à fixer dans le plan. Ordre de grandeur pressenti : quelques heures, environ
  2 000 photos, environ 20 événements.
- Faut-il un ADR pour ce nouveau mode d'accès (un jeton délégué, hors session, pour des envois
  hors du serveur de l'assistant) ? Ce point sera évalué au plan.
