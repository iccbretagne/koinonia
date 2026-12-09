# Spec 102 — Suivi des arrivants : jalons paramétrables

**Statut** : implémentée (PR #855, avec la spec 100) · **Date** : 2026-12-09

## Pourquoi

Le « Parcours » de la spec 100 figeait cinq jalons dans le code (Famille, PCNC/formations, Assidu,
Service, Discipolat). Chaque église nomme et découpe autrement le suivi d'un arrivant, et la pastille
« Formation » disparaissait de la liste dès qu'une seule formation était datée : on ne voyait ni ce
qui était en cours ni ce qui manquait.

## Quoi

1. L'onglet « Parcours » devient **« Suivi des arrivants »** (« Suivi » dans le menu). Les anciens
   liens mènent au nouvel écran.
2. Dans les **paramètres de l'intégration**, l'église règle ses jalons :
   - libellé, description, ordre ;
   - jalon **simple** (atteint ou non) ou **à étapes** (ex. Formation : PCNC 001 « Bienvenue dans le
     royaume », PCNC 101, PCNC 201, RTT), étapes ordonnées ;
   - seuil : **toutes les étapes** ou **au moins N** ;
   - **qui coche** : équipe d'intégration, pôle formation, équipe MSDP, référent MSDP de la personne
     (l'accès complet à l'intégration coche toujours tout).
3. Un jalon à étapes est **non commencé**, **en cours** (« Formation 2/4 ») ou **atteint** ; sa date
   est celle de l'étape qui fait franchir le seuil.
4. Un jalon ou une étape **déjà coché** ne se supprime pas : il s'**archive** (masqué, historique
   gardé, réactivable). Un jalon simple déjà coché ne reçoit pas d'étapes.
5. **Statistiques** de l'intégration : par jalon, atteints et en cours sur l'ensemble des dossiers,
   délai médian depuis l'ouverture du dossier, détail par étape ; cohortes des six derniers mois
   (dossiers ouverts, jalons atteints). Les statistiques du suivi pastoral montrent les mêmes jalons.
6. Les dates déjà saisies (famille, formations, assiduité, service, discipolat) sont **reprises**.

## Hors périmètre

- Jalons calculés automatiquement depuis d'autres modules (fiche STAR, discipolat).
- Suppression des anciennes colonnes (version ultérieure, une fois la reprise vérifiée en production).

## Critères d'acceptation

- Une église sans réglage voit le jeu par défaut ; ses modifications n'affectent qu'elle.
- La pastille d'un jalon en cours affiche « Libellé k/n » ; la barre d'avancement en tient compte.
- Une équipe ne coche que les jalons qui lui sont ouverts (403 sinon) ; sans aucun lien avec le
  suivi, le dossier n'existe pas (404).
- Supprimer un élément coché est refusé ; l'archiver est possible.
- Mobile : réglages en fenêtre plein écran, flèches d'ordre accessibles au doigt.
