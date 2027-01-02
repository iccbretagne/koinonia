# Spec 106 — Événement sans billets

## Contexte

Certains événements d'église (cocktail de bienvenue, temps fraternel) ne servent qu'à **compter les
inscrits** pour s'organiser. La billetterie (spec 074) est le bon outil pour l'inscription publique,
le site et le décompte adultes/enfants, mais elle émet toujours un billet nominatif avec QR code,
l'envoie par email et écrit la veille « Présentez votre billet à l'entrée ». Pour ces événements,
le billet inquiète plus qu'il n'aide : les personnes croient qu'on les contrôlera.

## Ce que l'organisateur veut

- Cocher ou décocher **« Billets nominatifs »** dans les Règles de l'événement (coché par défaut :
  rien ne change pour les événements existants).
- Décoché, la réservation **suffit** : personne n'a de billet à présenter.

## Comportement attendu (billets décochés)

1. Emails au contact (confirmation, modification, rappel de la veille, annulation, options
   libérées) : **aucun lien de billet** ; le rappel dit « Aucun billet à présenter : votre
   inscription suffit ».
2. Page « Ma réservation » : rubrique « Participants » au lieu de « Billets », sans « Afficher le
   billet », « Transmettre le billet » ni code de groupe ; corriger un nom et annuler une personne
   restent possibles.
3. Formulaire d'inscription : ne promet plus de billets.
4. Une adresse `/billet/<jeton>` (et son visuel PNG/PDF) répond comme un billet inconnu.
5. Administration : plus d'onglet « Visuel du billet », plus de bouton « Billet » dans les
   inscrits.
6. Assistant IA : `update_ticketing_event` accepte `ticketsEnabled` ; `ticketing_event` le montre
   dans les règles. Export, import et duplication le conservent (absent d'un ancien export : coché).

## Hors périmètre

- Les écrans de terrain (contrôle, restauration) ne changent pas : l'équipe peut toujours pointer
  par nom ou ajouter une personne sur place si elle le souhaite.
- Les jetons de billet restent dérivés comme avant : recocher la case rend les billets déjà émis
  de nouveau valables.
