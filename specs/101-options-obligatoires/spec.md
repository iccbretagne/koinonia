# Spec — Choix obligatoires et conditionnels des options de billetterie

- **Numéro** : 101
- **Statut** : Implémentée
- **Créée le** : 2026-12-09
- **Branche** : `feat/billetterie-options-obligatoires`
- **Origine** : anomalie de recette ANO-09 (Nuit de la Traversée 2027)

> Cette spec décrit **QUOI** et **POURQUOI**. Le technique est dans `plan.md`.

## Contexte & problème

Le formulaire d'inscription propose « Aucun » sur **toutes** les options, et la réservation
accepte un panier où il manque un choix. Une prestation peut être facultative (le repas) alors
que ses choix ne le sont pas dès qu'elle est prise (le dessert, sur place ou à emporter). Rien ne
permet aujourd'hui de le dire : l'organisateur l'écrit dans un texte, et la restauration
découvre des repas sans dessert ni mode de consommation.

Il faut distinguer **le caractère facultatif d'une prestation** du **caractère obligatoire de
ses choix**, de façon générique (aucune règle propre à un repas ou à un événement).

## Utilisateurs concernés

- **Organisateur** d'un événement (geste « configure ») : règle chaque option, à l'écran ou par
  l'assistant IA.
- **Inscrit** (public, sans compte) : remplit le formulaire et gère sa réservation.
- Restauration, trésorier, accueil : rien ne change pour eux.

## Comportement attendu

Chaque option reçoit deux réglages indépendants :

1. **Choix obligatoire** (oui / non, non par défaut).
2. **Proposée seulement si…** : une liste d'autres options du même porteur (participant ou
   réservation). Vide = toujours proposée. Sinon, l'option n'est proposée (et ne peut être prise)
   que si **l'une** de ces options est choisie par la même personne.

D'où les trois cas demandés :

| Réglage | Sens |
|---|---|
| non obligatoire, sans condition | **Facultative** (comportement historique) |
| obligatoire, sans condition | **Obligatoire** : chaque participant doit choisir |
| obligatoire, avec condition | **Obligatoire sous condition** : exigée dès qu'une des options listées est prise |

Un **groupe au choix unique** est une seule question : le caractère obligatoire s'applique au
groupe entier, une option choisie parmi celles proposées suffit.

### Scénario principal (Nuit de la Traversée)

1. Repas adulte classique et repas adulte poisson : groupe « Repas adulte », facultatif.
2. Dessert : obligatoire, proposé seulement si « Repas adulte classique » ou « Repas adulte
   poisson » est choisi.
3. Mode de consommation : obligatoire, proposé seulement si un repas adulte ou le repas enfant est
   choisi.
4. L'inscrit ne voit pas le dessert ni le mode de consommation tant qu'il n'a pas pris de repas.
   Dès qu'il prend un repas adulte, les deux apparaissent **sans « Aucun »** ; l'inscription est
   refusée tant qu'ils ne sont pas renseignés, avec un message qui nomme la personne et l'option.
5. S'il retire son repas, le dessert et le mode de consommation disparaissent et sont retirés de
   son panier ; le total est recalculé. S'il passe du classique au poisson, ses autres choix
   restent.

### Cas limites

- **Option obligatoire à un seul plat** : pas de « Aucun », mais le plat n'est jamais
  présélectionné : l'inscrit le choisit lui-même.
- **Groupe facultatif** (repas ou « Aucun ») : choisir un menu ne présélectionne plus de plat ;
  le plat devient alors exigé, sans « Aucun », sans rendre le groupe lui-même obligatoire.
- **Plat fermé, épuisé, option désactivée** : refusés, même par un appel direct au serveur.
- **Option conditionnelle envoyée sans sa condition** (appel direct) : refusée.
- **Chaîne** : une option dont la condition n'est plus proposée n'est plus proposée non plus.
- **Paramétrage incohérent refusé** : condition sur elle-même ou en boucle, sur une option
  inconnue, d'un autre porteur, ou du même groupe au choix unique (jamais réunies).
- **Option dont dépend une autre** : sa suppression est refusée tant que la condition existe
  (sa désactivation reste possible : l'option dépendante n'est alors plus proposée).
- **Réservations existantes** : rien n'est rendu obligatoire rétroactivement. Une réservation
  n'est contrôlée que lorsque ses options sont modifiées ou qu'un participant y est ajouté.

## Critères d'acceptation

Les 25 scénarios T01–T25 de l'ANO-09 ; leur correspondance avec les tests est dans `tasks.md`.

## Hors périmètre

- Condition portant sur **un plat précis** d'une option (seulement sur l'option) : les groupes et
  la liste « l'une de ces options » couvrent le cas de référence.
- Restriction d'une option à une tranche d'âge (un adulte peut toujours prendre un repas enfant).
- Ajout sur place par l'accueil (sans option) et vente sur place de la restauration.
- Visuel des billets, illustrations, tarifs, site, ouverture des inscriptions.
