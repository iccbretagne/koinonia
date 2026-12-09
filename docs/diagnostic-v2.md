# Koinonia V2 — Diagnostic et premier lot

Le premier lot proposé corrige la couverture du dernier jour d’une absence. Une STAR a déclaré son indisponibilité pour le 29 novembre. Koinonia a confirmé l’enregistrement alors que son service de 10 h restait au planning. En étendant la période au 30 novembre, le formulaire a affiché l’avertissement et l’enregistrement a créé le désistement attendu.

Les parcours et les écritures ont été joués en local avec des données fictives. La recette et la production ont été consultées en lecture seule. Ce document restitue le diagnostic du 25 novembre 2026.

## Sommaire

1. [Constats prioritaires](#1-constats-prioritaires)
2. [Revue UX/UI](#2-revue-uxui)
3. [Mesures et usages](#3-mesures-et-usages)
4. [Décisions d’architecture](#4-décisions-darchitecture)
5. [Pilote](#5-pilote)
6. [Harnais et preuves](#6-harnais-et-preuves)
7. [Feuille de route](#7-feuille-de-route)
8. [Décisions à valider](#8-décisions-à-valider)

## 1. Constats prioritaires

### Absence — le dernier jour est tronqué

**Observation et mesure.** Deux soumissions espacées pour le 29 seul ont créé deux périodes actives identiques, sans avertissement ni désistement. Les dates étaient stockées à minuit UTC. Le scénario témoin du 29 au 30 a affiché le service concerné. Après une panne simulée avant l’envoi, la relance a enregistré une période, créé un désistement et retiré le statut de service.

**Cause dans le code.** Plusieurs lectures comparent l’heure de l’événement directement à la date de fin stockée à minuit.

**Effort.** 2 à 3 jours de développement. Vérifier les périodes historiques saisies avec une heure, les effets après échéance et le cas d’une réponse perdue après une écriture réussie. [Processus des absences](processus/absences.md) · [Calcul du désistement](../src/modules/planning/services/withdrawals/absence.ts)

### Planning — la reprise demande de retoucher un statut

**Observation.** Après une panne simulée, la grille affiche « Non enregistré » et demande de modifier un statut pour réessayer. Le changement suivant persistait après rechargement. La vue Semaine a produit un PDF valide.

**Code.** La grille attend 1 s puis renvoie tous les statuts. Le chemin d’écriture effectue un upsert par membre.

**Effort.** 1 à 2 jours pour une reprise explicite. Vérifier les sauvegardes concurrentes, les écritures partielles, la réponse perdue et les notifications avant de changer le contrat. [Processus du planning](processus/planning-de-service.md) · [Grille](../src/components/PlanningGrid.tsx)

### Prochain service — l’accès est direct, le coût reste à isoler

**Observation.** Le prochain service, son horaire et ses actions sont visibles sur l’accueil mobile.

**Hypothèse tirée du code.** L’accueil attend une lecture qui couvre aussi les tâches, événements d’équipe et désistements. Une partie du filtrage intervient après la lecture.

**Effort.** 1 jour pour mesurer requêtes, lignes lues et temps jusqu’à la carte avec davantage d’historique. Vérifier que toute lecture allégée choisit le même service et se rafraîchit après édition ou désistement. [Chargement de Mon planning](../src/app/(auth)/planning/my-planning-data.ts)

### Accès — le routage réel diffère du guide

**Configuration déployée.** Traefik termine TLS sur reverseproxy03 et transmet aux deux serveurs applicatifs, qui écoutent sur 0.0.0.0:3001. Le guide décrit Traefik et Node sur le même hôte, avec Node sur la boucle locale.

**Effort.** Une demi-journée à un jour avec l’exploitant pour établir les sources réseau autorisées et documenter la topologie. L’écoute sur toutes les interfaces ne suffit pas à établir la joignabilité depuis Internet. [Guide de production](production.md#configuration-traefik)

### Harnais — le scénario nominal dépend de l’âge du jeu fictif

**Dépôt et exécution.** Les 103 migrations ont été rejouées sur MariaDB vierge. Le seed fournit les rôles utiles, mais son ancre du 1er août 2026 ne fournissait plus de service futur lors de l’audit. Il a fallu ajouter une affectation datée. La CI vérifie code, frontières, tests, migrations et build. Le scénario navigateur existant concerne l’éditeur de billet dans un montage isolé.

**Effort.** 1 à 2 jours pour le harnais du pilote. Vérifier la reprise depuis un checkout propre et relever chaque information redemandée par le second agent. [Seed fictif](../prisma/seed-dev.ts) · [CI](../.github/workflows/ci.yml)

## 2. Revue UX/UI

La revue examine l’orientation, la lisibilité, le retour après action et la récupération en cas d’échec. Les observations navigateur portent sur les profils STAR et responsable de département à 390 × 844 px. Les autres rôles, formats et familles d’écrans sont examinés à partir du code et du design system. Les gestes sur appareil réel, le clavier et les lecteurs d’écran restent à vérifier.

### Les trois parcours joués sur mobile

**Consulter son prochain service · STAR.** Sur l’accueil, la carte rend le service et son heure visibles dès le résultat chargé. Les actions « Voir l’équipe » et « Je ne peux plus » répondent à deux besoins distincts. Garder cette entrée directe. Lors de la reprise sur téléphone, demander à la STAR d’identifier sans aide le service, le jour, l’heure et sa prochaine action, puis de retrouver la même information dans « Mon planning ». Vérifier aussi le retour depuis l’équipe et la distinction entre chargement, aucun service et accès hors ligne. L’état vide est prévu dans le code. Sa compréhension et la fraîcheur hors ligne restent à vérifier. [Accueil](../src/app/(auth)/accueil/page.tsx) · [Mon planning](../src/app/(auth)/planning/MyPlanningView.tsx)

**Signaler une absence · STAR.** La barre du bas donne « Mon planning » et « Plus ». Le code expose la déclaration de période via « Disponibilités ». L’audit a ouvert cette page directement, donc le nombre de gestes et la facilité à découvrir ce chemin restent à mesurer. Une fois sur la page, « Pas disponible du … au … » ouvre un formulaire avec deux dates, un périmètre et un motif facultatif. Dans le scénario témoin, l’avertissement indique le service concerné et l’effet de la confirmation. Après une panne simulée, le formulaire reste ouvert et permet de relancer. Le cas d’une journée donne en revanche une confirmation d’enregistrement alors que le service reste planifié. La priorité est d’aligner l’aperçu, le résultat et le message final. Ensuite, tester l’intitulé « Déclarer une période d’indisponibilité » et vérifier que les utilisateurs distinguent spontanément une période, une réponse à la collecte et le désistement d’un service précis. [Navigation](../src/lib/navigation.ts) · [Formulaire](../src/components/UnavailabilityPeriodForm.tsx)

**Préparer et partager le planning · responsable.** La séparation entre « Saisie » et « Semaine » correspond aux actions d’édition et de partage. La grille a affiché une erreur de lecture avec « Réessayer ». Après un échec de sauvegarde simulé, elle a affiché « Non enregistré » et demandé un nouveau changement. Ajouter une action de reprise qui conserve la dernière modification et garde le retour d’enregistrement visible près du travail en cours. Sur petit écran, le code masque les libellés visuels de copie, PNG et PDF et conserve leur texte pour les technologies d’assistance. Le PDF a été généré pendant l’audit, mais la reconnaissance des trois icônes reste à tester. Vérifier sur téléphone que le responsable trouve l’export voulu et que le fichier reflète la dernière sauvegarde confirmée. [Grille](../src/components/PlanningGrid.tsx) · [Actions d’export](../src/components/ExportBar.tsx)

### Variantes de parcours selon le rôle

La vérification doit partir des droits effectifs dans l’église courante. Le rôle, la fiche STAR liée, les départements, l’adjonction et certaines fonctions d’équipe modifient les écrans ou les actions disponibles.

- **STAR.** Vérifier l’accueil personnel avec et sans service, « Mon planning » et la déclaration pour soi sur une fiche liée. La grille départementale éditable est hors de ce parcours.
- **Responsable et adjoint.** Vérifier les vues de son département, la déclaration pour un membre de son périmètre, la relance de l’équipe et l’édition selon l’échéance. Si le compte a aussi une fiche STAR liée, vérifier la distinction entre « pour moi » et « pour un STAR ». Un responsable d’un autre département sert de témoin pour les actions et données hors périmètre.
- **Ministre.** Vérifier la sélection entre plusieurs départements de son ministère, la déclaration pour autrui et le changement de contexte pendant la préparation ou l’export. Vérifier séparément la carte personnelle si le compte est lié à une fiche STAR.
- **Secrétaire.** Vérifier le suivi des départements, la vue des indisponibilités et les réglages de collecte. La fiche métier évoque une édition de la grille après échéance par le secrétariat. Le rôle Secrétaire seul a accès à la vue départementale, mais la route d’écriture exige `planning:edit`, absent de ce rôle dans le manifeste. Rejouer avec un compte Secrétaire seul et un compte cumulant des droits. Faire arbitrer le comportement attendu avant toute modification de permission.
- **Admin et Super Admin.** Vérifier la sélection de l’église et du département, les réglages et les variantes avant/après échéance. Sur un compte multi-église, changer d’église avec le même navigateur et vérifier que le contexte, les résultats et les actions se mettent à jour ensemble. Pour les rôles voisins, dont Reporter, contrôler les entrées et actions selon leurs permissions effectives, notamment en présence de rôles cumulés.

[Permissions du planning](../src/modules/planning/manifest.ts) · [Garde de la route d’écriture](../src/app/api/events/[eventId]/departments/[deptId]/planning/route.ts) · [Page Disponibilités](../src/app/(auth)/disponibilites/page.tsx) · [Fonctions de département](adr/0014-fonctions-departement-droits-ecriture.md)

### Formats à couvrir

- **Mobile.** La barre du bas et le menu « Plus » structurent l’accès. Vérifier en portrait et en paysage la visibilité du bouton de confirmation quand le clavier est ouvert, les zones de sécurité et la portée des commandes d’export et de sauvegarde. Le mode plein écran du formulaire et le dialogue de confirmation ont des usages différents.
- **Tablette.** Entre 768 et 1023 px, le rail de navigation s’accompagne de panneaux flottants. Vérifier l’ouverture et la fermeture au toucher, la place restante pour les tableaux et la grille, ainsi que la conservation du mois et du département lors d’une rotation.
- **Ordinateur.** À partir de 1024 px, la navigation latérale se déplie ou se réduit et mémorise ce choix. Vérifier le retour clavier depuis les panneaux, le parcours au clavier dans une grille dense, les actions accessibles sans survol et la lisibilité à 200 % de zoom.

[Navigation responsive](design-system/guidelines/10-navigation.md) · [Accessibilité et cibles tactiles](design-system/README.md#accessibilité) · [Dialogue](design-system/components/Dialog.md)

### Autres familles d’écrans à passer en revue

- **Listes et tableaux**, par exemple Demandes et Administration. Le design system prévoit des lignes compactes sur mobile et un tableau sur grand écran. Contrôler les informations disponibles dans les deux présentations, la conservation du tri et des filtres au retour, et la distinction entre état vide et aucun résultat filtré. [DataTable](design-system/components/DataTable.md)
- **Détails et formulaires**, par exemple fiche événement, nouvelle demande et formulaire public. Contrôler le retour vers la liste, les erreurs au niveau du champ, le retour du focus et la conservation de la saisie après un échec. Parcourir les états modifier, consulter et accès refusé avec les rôles correspondants. [Dialogue](design-system/components/Dialog.md) · [Fluidité](design-system/guidelines/20-fluidite.md)
- **Calendriers, grilles et synthèses**, par exemple Agenda, vues du planning et statistiques. Contrôler que période, équipe et église restent identifiables quand la place diminue. Vérifier les états sans événement ou en lecture seule, et l’accès au même détail depuis une liste ou une grille.
- **Éditeurs, médias et écrans de terrain**, par exemple éditeur de formulaire, audio et contrôle des billets. Contrôler la progression des traitements longs et la reprise après interruption. Pour le contrôle de billets, traiter à part la distinction entre opération en attente, synchronisée ou rejetée. Le test pertinent se fait sur deux téléphones, avec interruption puis retour du réseau. [Écrans hors ligne](adr/0026-ecrans-hors-ligne.md)

Pour chaque famille, choisir un écran représentatif et consigner le couple rôle–format, le point de départ, le premier état utilisable, les erreurs visibles et l’issue après reprise. Vérifier contraste, libellés d’icônes, ordre du focus et taille des cibles sur les états réellement affichés. Ces contrôles complètent les observations des trois parcours, qui restent prioritaires.

## 3. Mesures et usages

### Local — 25 novembre 2026

Révision 1e92e56. Chrome 135 headless, mobile émulé 390 × 844 px, localhost sans bridage réseau. Next.js 16.4.6 en développement avec Webpack et MariaDB 10.11. Données fictives comprenant 3 églises, 23 départements, 159 membres et 16 événements après ajout du témoin. Les temps vont du geste ou de la navigation au premier état visible utilisable. Certains essais ont subi des rechargements de développement.

- **STAR · prochain service.** Ouverture de l’accueil jusqu’à l’affichage du service en 0,75 à 1,07 s, sur 4 navigations préchauffées.
- **STAR · absence.** Ouverture de Disponibilités jusqu’à l’action de déclaration en 0,48 à 1,08 s, sur 4 navigations. Erreur visible en 6 ms après rejet local simulé, puis confirmation en 108 ms après relance réelle dans le scénario témoin, un essai de chaque.
- **Responsable · planning.** Grille utilisable en 1,03 à 13,28 s, sur 4 ouvertures incluant le premier passage. Sur un GET de grille à 5,4 s, le journal Next attribuait 4,1 s à la compilation. La sauvegarde a été confirmée en 1,15 s à la relance, dont 1 s de temporisation dans le code. Le PDF a été téléchargé en 0,71 s, un essai.

### Production — du 18 au 25 novembre 2026 UTC

Le journal Traefik du routeur applicatif principal totalise 36 172 requêtes sur la période.

- 699 GET de l’accueil, 193 de Mon planning et 839 du tableau de bord.
- 99 GET et 46 PUT de grille. Les PUT ont tous renvoyé un 2xx, avec une moyenne de 80 ms et aucun délai d’au moins 500 ms.
- 7 GET de la vue semaine et 48 PUT de réponse de disponibilité. Aucun POST d’absence observé sur ce routeur durant la période.

Les compteurs incluent potentiellement du préchargement et des visites répétées. Ils ne mesurent ni les personnes uniques ni la réussite du parcours. Aucun retour utilisateur direct n’a été recueilli. Les trois parcours sont retenus, avec l’absence en tête pour son impact métier.

### Chaîne d’accès — relevé du 25 novembre

La recette exécutait 1.44.0-1e92e56 et la production 1.44.0 lors du relevé. Sur reverseproxy03, les extraits de traefik.yaml et conf.d/iccrennes.yaml confirment la redirection HTTP, HSTS à 31 536 000 s, forwardedHeaders.insecure à false et les deux backends distincts. Le routeur HTTPS applicatif de recette exclut TRACE et CONNECT. Aucun délai spécifique à Koinonia n’a été relevé dans ces extraits. Les délais effectifs et les règles réseau amont restent à établir.

Côté application, le proxy contrôle le module et la présence du cookie. Les routes et services vérifient la session, l’église et le périmètre. Les journaux publics et les mesures locales portent sur des exécutions différentes et n’ont pas été corrélés requête par requête. [Proxy applicatif](../src/proxy.ts)

## 4. Décisions d’architecture

### Frontières et rendu de l’accueil

Le monolithe et les gardes actuelles préservent une exploitation unique et des périmètres explicites. Une amélioration locale peut borner la lecture du prochain service et afficher progressivement les sections secondaires. Si la lecture se révèle coûteuse ou difficile à partager, examiner une vue de lecture dans le module planning. Une projection persistée demande une alimentation, un contrôle de fraîcheur et la possibilité de rétablir temporairement la lecture en direct. Un service séparé ajoute déploiement et coordination des accès. Aucun gain correspondant n’est établi.

**Expérience.** Comparer les variantes sur deux volumes avec des résultats métier identiques. Mesurer les requêtes, les lignes lues et le temps jusqu’à la carte. [ADR 0001](adr/0001-architecture-modulaire-monolithe.md)

### Intégrité des écritures du planning

Observer d’abord les limites du contrat actuel. Une amélioration locale peut écrire les lignes modifiées dans une transaction. Si des écrasements ou des répétitions significatives apparaissent, envisager une version de grille ou une commande idempotente. Un changement de contrat demande une période de compatibilité et la possibilité de rétablir l’ancien client.

**Expérience.** Rejouer deux modifications concurrentes, une erreur partielle et une réponse perdue. Vérifier l’échéance, l’unicité du débrief, les désistements, les droits du département et l’isolation entre églises.

### Cache et traitements asynchrones

Garder les lectures métier fraîches pendant le pilote. Si le profilage le justifie, essayer une déduplication limitée à une requête. Avant tout cache de pages personnalisées, vérifier le changement d’église, de compte, la révocation des droits et la fraîcheur après mutation. Le service worker actuel met en cache des réponses de pages, avec l’URL comme clé de recherche.

Mesurer séparément transaction, audit et notifications. Si les notifications dominent, comparer l’existant, le regroupement local et une file transactionnelle MariaDB. Cette dernière demande un suivi des retards, une reprise et une déduplication. Le retour arrière prévoit la vidange des tâches confiées au worker.

Le pilote tient dans la constitution actuelle. Une file généraliste mérite un ADR sur l’atomicité, la livraison et la reprise. Une évolution hors ligne du planning mérite de compléter la politique de fraîcheur et de changement d’identité. [Constitution](../specs/constitution.md) · [ADR 0007](adr/0007-worker-hors-nextjs-table-jobs.md) · [ADR 0021](adr/0021-planificateur-taches-cron.md) · [ADR 0026](adr/0026-ecrans-hors-ligne.md) · [Service worker](../public/sw.js)

## 5. Pilote

**Comportement attendu.** La période couvre la totalité de sa dernière journée, y compris si les deux dates sont identiques. L’aperçu, l’enregistrement et la disponibilité lue dans la grille appliquent la même règle. La convention actuelle des jours UTC permet d’utiliser une borne exclusive au début du jour suivant en conservant les dates stockées. [Règle de verrouillage](../src/lib/absence-lock.ts) · [Spec 062](../specs/062-desistement-periode/spec.md)

### Critères d’acceptation et non-régression

- Pour une période d’une journée, le service de 10 h est annoncé avant confirmation. La confirmation crée une période et un désistement. Mon planning et la grille reflètent le résultat. Un service à la borne du lendemain est exclu.
- Après échéance, la règle d’alerte s’applique et le service reste au planning. Modifier ou annuler une période préserve les désistements indépendants et les remplacements déjà décidés.
- Vérifier le ciblage par département, la priorité d’une réponse explicite et les droits du déclarant. Une seconde église fictive sert de témoin d’isolation pour l’aperçu, l’écriture et la lecture.
- Un double appui pendant l’envoi et une relance après échec injecté avant écriture produisent au plus une période et un désistement. Rejouer et consigner aussi le résultat d’une réponse perdue après écriture. L’idempotence générale des créations fait l’objet d’une décision distincte.

### Protocole avant et après

Rejouer le même scénario sur la révision d’audit puis sur la PR. Le scénario doit échouer avant la correction et passer après. Relever les durées dans les mêmes conditions sur cinq passages, avec une base réinitialisée par passage. La CI vérifie les résultats métier. Les durées restent des mesures jusqu’à l’obtention d’une référence stable.

## 6. Harnais et preuves

- Partir du flux spec.md → plan.md → tasks.md. La tâche contient les rôles, les données, les résultats visibles et les invariants.
- Ajouter un seul point d’entrée, proposé sous le nom `npm run test:e2e:pilot`. Il lance le scénario mobile sur l’application réelle, avec une MariaDB jetable, les migrations et une fixture datée par rapport à une référence UTC consignée. La fixture fournit une STAR avec un service, un responsable de département et une seconde église.
- Utiliser un checkout isolé, des variables locales explicites et un profil navigateur hors du répertoire surveillé par Next.js. Garder les secrets, clés SSH, données de formation issues du réel et services externes hors de l’environnement. La connexion fictive reste réservée à l’application de développement liée à localhost.
- Exécuter le job sans SSH ni Incus, en complément du typage, du lint, des frontières et des tests existants. La PR fournit la commande, les SHA, le résultat avant/après, les assertions navigateur et base, et les interventions humaines motivées. Ne conserver que les preuves fictives et expurgées, sans cookies, jetons ou en-têtes de session.
- Le second agent part de la tâche et du dépôt seuls. Il reproduit l’échec initial et vérifie la correction. Ses demandes, commandes non reproductibles et preuves illisibles deviennent des améliorations du harnais.

Pendant l’audit, le choix du local et les autorisations d’accès du poste ont demandé une intervention humaine. L’ajout du service futur et le déplacement du profil Chrome ont été manuels. Le harnais doit prendre en charge ces deux opérations. [Consignes agents](../CLAUDE.md) · [Connexion fictive](../src/app/api/auth/dev-login/route.ts)

## 7. Feuille de route

1. **Pilote.** Valider la règle de date, écrire la spec, livrer le harnais et la correction, puis faire reprendre la tâche par le second agent. En parallèle, faire confirmer par l’exploitant les règles réseau du port applicatif.
2. **Ergonomie.** Sur téléphone, reprendre l’accès à Disponibilités via Plus et la reprise d’une sauvegarde de grille. Chronométrer depuis l’entrée normale et vérifier la persistance après rechargement.
3. **Capacité.** Sur une recette autorisée avec uniquement des données fictives, proposer 3 églises, 300 membres et 12 mois d’historique par église. Faire 2 min à 2 sessions puis 5 min à 10 sessions, à 5 actions/s au total maximum. Mélanger 60 % de consultations personnelles, 30 % de lectures de grille et 10 % d’écritures sur des objets isolés. Jouer séparément 5 exports d’une semaine de 40 personnes.

Pour l’essai de capacité, arrêter sur donnée hors périmètre, doublon, 3 réponses 5xx consécutives, p95 supérieur à 3 s pendant 1 min ou CPU applicatif ou base au-dessus de 85 % pendant 30 s. Relever temps navigateur, proxy, application, SQL et saturation des connexions sur le même créneau. Ajouter un identifiant de corrélation expurgé en recette si nécessaire. Aucun essai de charge n’a été réalisé.

## 8. Décisions à valider

1. Valider le dernier jour inclus selon la convention UTC existante, avec application aux lectures des périodes existantes et sans création rétroactive de désistements.
2. Valider la correction de couverture et son harnais, avec mesure du risque de doublon après perte de réponse. Traiter l’idempotence générale dans un lot distinct si nécessaire.
3. Valider comme critère de sortie le rejeu depuis un checkout propre et en CI sans secret, puis la vérification par un deuxième agent à partir de la tâche et du dépôt seuls.
