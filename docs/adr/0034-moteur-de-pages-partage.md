# ADR-0034 — Un moteur de pages publiques partagé

- **Statut** : Accepté
- **Date** : 2026-11-28

## Contexte

La spec 084 a créé, dans la billetterie, un moteur de pages : document JSON validé, blocs typés,
brouillon et version publiée, images réencodées, contrôle de contraste, aperçu, sans HTML libre.
La spec 094 a le même besoin pour le portail d'accueil (public) et pour le guide du conseiller
(interne, réservé aux personnes habilitées). Un
module ne peut pas importer un autre module.

## Décision

Le moteur devient une infrastructure partagée, sans propriétaire métier : schémas et traitement
d'image dans `src/lib/site-engine/`, rendu dans `src/components/site/`, éditeur dans
`src/components/site-editor/`.

Chaque usage garde dans **son module** ses données (tables, images), ses droits, ses routes et son
**schéma de document**, qui restreint les blocs et destinations permis. Le moteur ne lit pas la
base et ne connaît aucun module.

Le moteur sert donc des usages **publics et privés** : il ne porte aucun droit. La mutualisation
du code n'entraîne jamais celle des données, du stockage, des routes ni des accès.

## Alternatives considérées

- **Copier le moteur** — deux surfaces publiques à corriger et à auditer.
- **Importer `ticketing` depuis le portail** — contraire aux frontières (ADR-0012), et désactiver
  la billetterie casserait le portail.
- **Un module `pages` propriétaire de tous les documents** — mêlerait les droits et les données de
  domaines différents, et imposerait de migrer les sites existants.

## Conséquences

- Une correction de sécurité ou d'accessibilité profite à tous les usages.
- Une évolution du moteur doit être testée sur chaque usage ; les champs ajoutés restent
  facultatifs pour que les documents enregistrés demeurent valides.
- Les tables d'images sont propres à chaque usage, au prix d'un peu de répétition.

## Références

Spec 084, ADR-0031, spec 094.
