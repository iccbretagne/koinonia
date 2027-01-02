# Spec 106 — Interface 2.0, mobile d'abord

**Statut** : en essai sur la démo · **Origine** : demande d'Ismaël du 2027-01-02, entretien avec Ophélie du 2026-12-28

## Pourquoi

- Les gestes courants, la gestion du planning en tête, sont jugés pénibles.
- En arrivant, les gens ne savent pas où aller : « Comment je peux faire telle ou telle action ? »
- L'église utilise surtout le téléphone. Beaucoup cumulent plusieurs fonctions.

## Ce qui ne change pas

Contenu, adresses, droits, notifications, données. Structure de l'ordinateur (menu latéral). La
comptabilité n'est pas reprise dans ce lot.

## Exigences

1. **L'accueil répond à « qu'est-ce que je dois faire ? »** : d'abord ce qui attend la personne, files vides absentes.
2. **Un bloc par responsabilité**, tous rôles réunis, sans changer de vue : mon service, mes départements, les personnes, les événements, la communication, les finances, à disposition, réglages.
3. **Chercher un geste avec ses mots** (« je ne peux pas servir », « remboursement ») depuis l'accueil, le menu et la barre du haut.
4. **Planning d'une équipe** : liste des dates avec qui est placé ; un bouton « Placer » par personne ; Débrief et Remplaçant une fois placée ; reprise des personnes d'une autre date sauf indisponibles, pour cette équipe seulement ; passage à la date suivante ; « Moi » et ses équipes au même endroit.
5. **Dire si je suis là** : un appui par date, enregistré aussitôt ; « Je peux » pour toutes les dates sans réponse ; l'avertissement de désistement reste.
6. **Listes** : une ligne par élément, geste principal à l'appui, autres gestes sous « ⋯ », cases à cocher à la demande.
7. **Accueil ajustable** : modèle par rôle réglé par l'administration, puis ajustement personnel. À plusieurs rôles, un bloc n'est masqué que si tous ses rôles le masquent. Masquer ne retire rien du menu ni de la recherche.
8. **Aucune page accessible aujourd'hui ne disparaît.** Retour à l'interface actuelle à tout moment.

## Critères de réussite

- Un responsable remplit trois dates sans revenir à l'accueil ni à une liste déroulante.
- Un STAR répond pour un mois en un appui par date, sans bouton « Enregistrer ».
- Aucun défilement horizontal à 390 px, cibles d'au moins 44 px, thème clair et sombre.
