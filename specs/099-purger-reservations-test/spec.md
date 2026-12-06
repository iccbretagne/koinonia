# Spec — Billetterie : purger les réservations de test

- **Numéro** : 099
- **Statut** : Implémentée
- **Créée le** : 2026-12-06
- **Branche suggérée** : `feat/billetterie-purge-test`

> ⚠️ Cette spec décrit **QUOI** et **POURQUOI** — jamais **COMMENT**.
> Aucun nom de table, de librairie, d'endpoint ou de composant ici. Le technique va dans `plan.md`.

## Contexte & problème

Avant d'ouvrir un événement de billetterie au public, l'équipe le teste en conditions réelles :
elle s'inscrit, déclare et confirme des paiements, scanne des billets au contrôle d'entrée,
remet des repas, vend sur place. Ces essais laissent des traces qui faussent l'événement réel :
places comptées comme prises, stocks d'options entamés, jauge et présences non nulles, totaux de
paiements, références de réservation qui ne commencent plus à 1, alerte « presque complet » déjà
partie.

Aujourd'hui, il n'existe aucun moyen de repartir de zéro sans tout recréer. Annuler les
réservations une par une libère les places, mais laisse paiements, passages et ventes, et ne
remet pas les compteurs à zéro. Dupliquer l'événement fait perdre son adresse, son site publié
et ses liens déjà partagés.

Il faut une remise à zéro des **données d'inscription** d'un événement, qui garde **tout son
paramétrage**, et qui soit sûre : on voit ce qui va disparaître avant de confirmer.

## Utilisateurs concernés

- **Admin, Secrétaire, Super Admin** (gestion de la billetterie de l'église) : purgent les
  réservations de test de n'importe quel événement de leur église.
- **Organisateur** de l'événement (rôle d'événement, n'importe quel compte de l'église, STAR
  compris) : purge les réservations de test de **cet** événement, puisque c'est lui qui conduit
  les essais.
- **Trésorier, Accueil / sécurité, Restauration, Communication, Observateur** : ne purgent pas.
  Ils constatent le résultat (compteurs à zéro).
- **Personnes inscrites pendant les tests** (souvent l'équipe elle-même) : leurs liens de
  réservation et de billet ne mènent plus à rien. Aucun message ne leur est envoyé.
- **Assistant IA connecté** (serveur MCP) : peut proposer la purge en aperçu, puis l'exécuter
  après l'accord explicite de la personne connectée, avec les mêmes droits que l'écran.
- Ministre, Resp. département, STAR, Faiseur de Disciples, Reporter, Comptable, Référent soins
  pastoraux : aucun changement, sauf s'ils sont Organisateur de l'événement.

## Comportement attendu

### Scénario principal

1. Le Secrétaire a ouvert l'événement « Nuit de la traversée » pour que l'équipe le teste :
   6 réservations, 11 participants, 4 paiements dont 2 confirmés, 9 passages au contrôle,
   3 repas remis, 2 ventes sur place.
2. Dans l'onglet de gestion de l'événement, il choisit « Purger les réservations de test ».
3. Un aperçu présente ce qui va être supprimé : le nombre de réservations, de participants,
   d'options réservées, de paiements (et leur total), de passages au contrôle, de remises et de
   ventes sur place. Il présente aussi ce qui sera remis à zéro : places prises, stocks d'options
   consommés, jauge et présences, numérotation des réservations, alerte de jauge. Une liste des
   réservations concernées (référence, nom du contact, nombre de participants) permet de vérifier
   qu'il s'agit bien d'essais.
4. L'aperçu rappelle ce qui est conservé : paramétrage de l'événement, tarifs, options et menus,
   équipe et rôles, postes et affectations, site et images, visuel du billet personnalisé,
   formulaires liés.
5. Il confirme explicitement, en recopiant un mot de confirmation affiché (par exemple le nom
   court de l'événement).
6. Tout est supprimé d'un seul tenant : soit tout disparaît, soit rien ne change.
7. L'événement affiche 0 réservation, toutes les places sont disponibles, les stocks sont
   entiers, la jauge est à zéro, et la prochaine réservation porte la référence n° 1.
8. La purge est inscrite à l'historique de l'église : qui, quand, quel événement, combien de
   chaque élément, sans aucun nom ni coordonnée.

### Scénarios alternatifs / cas limites

- **Rien à purger** : l'aperçu l'indique et la confirmation n'est pas proposée.
- **Données changées entre l'aperçu et la confirmation** (une nouvelle réservation arrive, un
  passage est synchronisé) : la purge est refusée et un nouvel aperçu est demandé. On ne supprime
  jamais ce qu'on n'a pas montré.
- **Événement clôturé** : purge impossible (des inscriptions simplement fermées se purgent). Ses données suivent la durée de
  conservation déjà prévue.
- **Vraies réservations mêlées aux essais** : la purge porte sur **toutes** les réservations de
  l'événement, sans sélection. C'est ce qui permet de repartir vraiment de zéro, numérotation
  comprise. L'aperçu le dit clairement et liste les réservations, pour qu'on ne purge pas un
  événement déjà annoncé au public par erreur.
- **Appareil de contrôle ou de restauration hors ligne** qui synchronise après la purge des
  passages ou des ventes enregistrés avant : ils ne recréent pas de données de test. L'écran de
  terrain repart d'un instantané à jour.
- **Lien de réservation ou de billet d'un testeur** ouvert après la purge : même message
  qu'une réservation inconnue.
- **Membres de l'équipe** (badges, affectations) : conservés ; seuls leurs **passages** au
  contrôle sont supprimés.
- **Assistant IA** : l'aperçu ne modifie rien et donne les mêmes chiffres que l'écran.
  L'exécution exige la confirmation de la personne, refait les mêmes contrôles de droit et
  d'état, et échoue si les données ont changé depuis l'aperçu. L'assistant ne reçoit ni nom ni
  coordonnée des personnes inscrites, seulement des nombres et des références.
- **Autre église** ou événement inconnu : même réponse qu'un événement absent.

## Critères d'acceptation

- [x] Un aperçu, qui ne modifie rien, chiffre chaque catégorie supprimée et chaque compteur remis à zéro.
- [x] La purge n'a lieu qu'après une confirmation explicite, distincte d'un simple clic.
- [x] Après la purge, l'événement n'a plus aucune réservation, participant, option réservée,
      paiement, passage, remise ni vente sur place.
- [x] Places disponibles, stocks d'options, jauge, présences et alerte de jauge reviennent à
      l'état d'un événement jamais réservé ; la prochaine réservation reprend à la référence n° 1.
- [x] Paramétrage, tarifs, options, menus, rôles, postes, affectations, site, images, visuel du
      billet et formulaires liés sont identiques avant et après.
- [x] Une erreur au milieu de la purge ne laisse aucune suppression partielle.
- [x] Des données arrivées après l'aperçu font refuser la purge.
- [x] Un événement clôturé ne peut pas être purgé ; un événement aux inscriptions fermées le peut.
- [x] Seuls les rôles autorisés voient l'action et peuvent l'exécuter (écran et assistant IA).
- [x] La purge est journalisée sans donnée personnelle.
- [x] Un appareil hors ligne ne recrée pas de passage ni de vente d'avant la purge.
- [x] L'assistant IA propose la purge en deux temps (aperçu, puis confirmation) avec les mêmes
      règles que l'écran.

## Hors périmètre

- Supprimer l'événement, son site ou son paramétrage.
- Rembourser qui que ce soit : Koinonia n'encaisse rien, les tests ne mettent pas d'argent réel en jeu.
- Prévenir les personnes inscrites pendant les tests.
- Purger les réponses aux formulaires liés à l'événement.
- Marquer une réservation comme « de test » au moment de la créer.
- Purger un événement clôturé (la durée de conservation s'en charge déjà).

## Questions ouvertes

Tranchées le 2026-12-06 :

- Périmètre : **toutes** les réservations de l'événement, sans sélection.
- Droit : Super Admin, Admin, Secrétaire (gestion de la billetterie de l'église) et
  **Organisateur** de l'événement.
