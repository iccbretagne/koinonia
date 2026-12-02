# ADR-0036 — Commandes entre églises : un objet créé par un tenant et traité par un autre

- **Statut** : Accepté (plan du lot 7 de la spec 097, 2026-12-02)
- **Date** : 2026-12-02

## Contexte

La librairie (spec 097) est tenue par une église **fournisseur** (Rennes). D'autres églises
(Vannes…) commandent des livres pour leurs fidèles, aujourd'hui par des listes tenues dans le
navigateur d'eLib, que le fournisseur ne reçoit pas de façon fiable.

L'ADR-0010 encadre déjà un accès transverse entre églises : un **octroi nommé et dirigé**
(`AudioLibraryShare`), vérifié par un helper du module, qui ouvre une **lecture** et rien
d'autre. Le besoin de la librairie va plus loin : l'église invitée **crée** un objet (la
commande) que l'église fournisseur **traite** (préparation, remise, règlement). C'est une
écriture partagée entre deux tenants, et la commande contient des données personnelles des
fidèles de l'église invitée (nom, téléphone, pour la distribution des sachets).

## Décision

1. **Même socle que l'ADR-0010** : un octroi dirigé fournisseur → invité, géré par le
   fournisseur, journalisé, révocable, unidirectionnel. Ni hiérarchie d'églises ni héritage.
2. **Ce que l'octroi ouvre, et rien d'autre** : lire le catalogue actif du fournisseur avec une
   disponibilité indicative (seuil unique réglé par le fournisseur), créer des commandes et
   suivre les siennes. Jamais le stock exact, les origines, les ventes, la trésorerie, ni les
   commandes d'autres églises. Passer ces gardes ne confère **aucune autre permission** dans
   l'église fournisseur (test de non-contamination, comme l'ADR-0010).
3. **Une commande a deux côtés, et chaque côté a son église qui fait foi.** Le côté invité
   (brouillon, envoi, annulation avant « Prête ») est évalué dans l'église invitée ; le côté
   fournisseur (réception, préparation, indisponibilités, remise, règlement) dans l'église
   fournisseur. Chaque route est propre à un côté (`/orders/…` pour l'invité,
   `/orders/…/supply` pour le fournisseur) et sa garde évalue l'église **de ce côté, lue sur la
   commande**, jamais le contexte d'église affiché.
4. **Données personnelles réparties par côté.** Le détail nominatif complet (nom, téléphone)
   reste stocké et lisible **dans l'église invitée seulement**. Le fournisseur ne reçoit que les
   quantités par titre et, par sachet, le prénom et l'initiale du nom. Ces libellés suivent la
   purge RGPD de la commande.
5. **Le stock ne bouge que par une vente.** La remise d'une commande est enregistrée chez le
   fournisseur comme une vente au canal « Commande d'église », l'église cliente en client : la
   partie double, l'allocation et les sommes dues aux origines s'appliquent sans exception.

## Alternatives considérées

- **Commande créée dans l'église fournisseur par un compte de l'église invitée** — *Raison de
  l'écarter* : il faudrait donner aux référents un rôle dans l'église fournisseur, donc des
  permissions transverses à tout le tenant ; contraire à l'ADR-0010.
- **Copie de la commande dans chaque église (deux objets synchronisés)** — *Raison de
  l'écarter* : deux sources de vérité pour un même cycle, synchronisation à maintenir, statuts
  qui divergent.
- **Transmettre tout le détail nominatif au fournisseur** — *Raison de l'écarter* : chaque église
  ne doit garder que les données de ses propres fidèles (décision 9 de l'étude).
- **Généraliser un mécanisme de « partage entre églises » dans le noyau** — *Raison de
  l'écarter* : un seul besoin d'écriture partagée à ce jour ; un helper par module reste la règle
  (constitution, II).

## Conséquences

- Un nouveau motif existe : un objet à **deux églises qui font foi**, chacune pour son côté.
  Toute future écriture partagée entre tenants devra s'y référer ou s'en écarter par un ADR.
- Les tests d'isolation doivent couvrir les deux côtés : un invité ne lit jamais le côté
  fournisseur au-delà de ce que l'octroi ouvre, et inversement le fournisseur ne lit jamais le
  détail nominatif.
- La révocation d'un octroi n'efface pas les commandes en cours : elles restent traitables
  jusqu'à leur clôture, mais aucune nouvelle commande ne peut être créée.
- La purge RGPD porte sur les deux côtés d'une même commande.

## Références

- Spec 097 (`specs/097-librairie/spec.md`), lot 7
- Étude préalable : `docs/etude-integration-elib.md`, §3
- ADR-0010 (accès transverse inter-églises), ADR-0014 (fonction de département), ADR-0021 (purges)
