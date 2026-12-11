# Spec 104 — Options de billetterie réservées à des tranches d'âge

## Pourquoi

La spec 101 a laissé hors périmètre la restriction d'une option à une tranche d'âge. Sur la Nuit
de la Traversée 2027, le menu enfant (5 €) reste choisissable par un adulte, et un enfant peut
prendre un menu adulte : l'organisation veut réserver chaque menu à son public.

## Quoi

- Une option **par participant** peut être réservée à une ou plusieurs tranches d'âge (Adulte,
  12–17 ans, Enfant, Moins de 3 ans). Sans tranche cochée : proposée à tous (comportement actuel,
  aucun événement existant ne change).
- Un participant ne voit que les options de sa tranche ; changer sa tranche retire les options qui
  lui sont fermées, et ce qui en dépendait (spec 101), et le total est recalculé.
- Une option obligatoire réservée à une autre tranche n'est jamais exigée.
- Le serveur refuse (400, message nominatif) une option fermée à la tranche du participant, à
  l'inscription, à la modification des options et à l'ajout d'un participant.
- Réglable dans l'écran Options (« Proposer seulement aux tranches d'âge… »), par l'outil MCP
  `edit_ticketing_option` (`ageGroups`, aperçu puis confirmation) et conservé à
  l'export / import / duplication. Refusé sur une option par réservation.

## Hors périmètre

- Prix différent d'une même option selon l'âge (créer deux options).
- Changement de tranche d'un participant déjà inscrit.
