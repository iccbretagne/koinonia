# Spec — Librairie (réintégration d'eLib)

- **Numéro** : 097
- **Statut** : Validée — lot 0 implémenté
- **Créée le** : 2026-12-02
- **Branche suggérée** : `feat/librairie` (feature longue, sous-PRs par lot)
- **Entrée** : [étude préalable](../../docs/etude-integration-elib.md), décisions 1 à 10

> ⚠️ Cette spec décrit **QUOI** et **POURQUOI**, jamais **COMMENT**.
> Le technique (données, gardes, partage entre églises, reprise) va dans `plan.md` et dans l'ADR
> des commandes entre églises.

Cette spec couvre l'ensemble de la librairie, découpée en lots (§ « Découpage »). Le **lot 0**
est détaillé jusqu'aux critères d'acceptation. Les lots suivants sont décrits par leur
comportement attendu. Chacun sera précisé (critères fins, écrans) au moment de son plan, dans
cette même spec.

## Contexte & problème

La librairie d'ICC Rennes vend des livres à chaque culte. Elle tient son activité dans
**eLib**, une application séparée : caisse, stock, deux origines de stock (Cité Royale en
dépôt-vente, ICC Rennes en fonds propre), sommes reversées à Cité Royale, caisse en espèces,
réservations, vitrine publique, scanner sur téléphone et commandes des autres églises.

eLib pose aujourd'hui quatre problèmes :
- **aucune page n'est protégée** : quiconque connaît l'adresse a les droits d'administration ;
- les vendeurs sont des **prénoms sans compte** : on ne sait pas qui a réellement encaissé ;
- elle ne connaît **qu'une église** : Vannes et les autres églises commandent par des listes
  tenues dans leur navigateur, que Rennes ne reçoit pas de façon fiable ;
- c'est une application de plus à maintenir et à sauvegarder, à côté de Koinonia, qui sait déjà
  tout cela (comptes, rôles, multi-église, trésorerie, notifications).

L'équipe eLib demande elle-même son intégration dans Koinonia et participera à la recette.

## Utilisateurs concernés

| Qui | Ce qu'il peut faire |
|---|---|
| **Super Admin** | Tout, dans toute église |
| **Admin** | Tout dans la librairie de son église : caisse, catalogue, stock, trésorerie de la librairie, partages, commandes |
| **Secrétaire** | Consulter (stock, ventes, statistiques) ; commander auprès d'une église fournisseur |
| **Comptable** | Consulter ; tenir la trésorerie de la librairie (reversements, mouvements de caisse, règlements des églises) |
| **Équipe Librairie** (membres d'un département de fonction « Librairie », STAR compris) | Vendre, réceptionner du stock, déclarer un ajustement soumis à relecture, prendre une réservation, et, dans une église invitée, commander |
| **Responsables et adjoints** du département Librairie | Les droits de gestion de la librairie de leur église (catalogue, ajustements, validation des journées, relecture, partages, commandes reçues) |
| **Ministre, Resp. département, Faiseur de Disciples, Reporter, STAR, Référent soins pastoraux** hors équipe | Aucun accès. Le Ministre du ministère qui porte le département Librairie n'y gagne rien d'office |
| **Visiteur sans compte** | Consulter la vitrine publique et réserver un livre (lot 5) |

Composer le département Librairie devient une **décision de sécurité** : y ajouter quelqu'un lui
donne accès à la caisse.

## Comportement attendu

### Lot 0 — Socle : accès, équipe et entrée dans la navigation

#### Scénario principal

1. Un Admin de Rennes ouvre les fonctions de département et attribue la fonction
   **« Librairie »** au département qui tient la librairie.
2. Les membres de ce département (fiches STAR liées à un compte), ses responsables et adjoints,
   les Admins, Secrétaires et Comptables de Rennes voient désormais une entrée **« Librairie »**
   dans l'espace **Ressources**.
3. L'entrée ouvre un **accueil à cartes** : chaque personne n'y voit que les cartes de ce qu'elle
   a le droit de faire (caisse, catalogue, stock, ventes, réservations, commandes, trésorerie,
   statistiques, paramètres). Au lot 0, les cartes mènent à des écrans encore vides qui
   l'annoncent clairement.
4. Une personne qui n'a qu'une seule carte arrive directement sur l'écran correspondant.
5. Les autres comptes de l'église ne voient l'entrée nulle part : ni dans la barre latérale, ni
   dans le panneau « Plus », ni dans la recherche (⌘K), ni dans le guide.

#### Scénarios alternatifs / cas limites

- **Si l'instance désactive la librairie**, l'entrée, les écrans et la vitrine disparaissent pour
  tout le monde, comme pour les autres modules désactivables. Une adresse de la librairie répond
  alors comme une page inexistante.
- **Si aucun département ne porte la fonction « Librairie »**, seuls les Admins, Secrétaires et
  Comptables voient l'entrée, selon leurs droits.
- **Quand une personne quitte le département Librairie**, elle perd l'accès dès sa prochaine page.
- **Si le Ministre du ministère** qui porte le département Librairie n'est pas lui-même membre ni
  responsable du département, il ne voit pas l'entrée.
- **Pour une personne qui a des rôles dans deux églises**, l'accès est évalué dans l'église
  courante uniquement.
- **Sur mobile**, la barre du bas ne change pas ; la librairie se trouve dans « Plus ».
- **Une adresse de la librairie ouverte sans droit** répond comme une page inexistante, sans
  révéler qu'il y a une librairie dans l'église.

### Lot 1 — Catalogue, origines et stock

- L'équipe gère le **catalogue** : titre, auteur, éditeur, code-barres ou ISBN, catégorie, prix,
  couverture, état actif ou retiré ; et des **packs** (plusieurs livres vendus ensemble).
- La couverture et les informations d'un livre peuvent être **recherchées par ISBN** dans des
  catalogues publics de livres et dans les boutiques en ligne des éditeurs déclarés.
- Chaque église déclare ses **origines de stock** (ex. Cité Royale à 70 % reversés, ICC Rennes en
  fonds propre), avec un ordre de priorité.
- Le **stock** se constate, il ne se saisit pas : il résulte des réceptions, des ajustements et
  des ventes. Une réception indique le livre, l'origine, la quantité et le coût. Une erreur se
  corrige par un **ajustement** motivé (casse, perte, don, inventaire), jamais en réécrivant la
  réception.
- Un **inventaire** compare le stock constaté au stock compté et propose les ajustements.
- Un ajustement déclaré par un simple membre de l'équipe attend la **relecture** d'un
  responsable avant de compter (lot 9 si l'équipe accepte de le différer).

### Lot 2 — Reprise des données d'eLib

- Tout l'historique d'eLib est repris : catalogue, origines, réceptions, ajustements, sessions de
  caisse, ventes et paiements, sommes reversées, mouvements de caisse, réservations, journal.
- La reprise est **rejouable** : on peut la relancer autant de fois que nécessaire pendant la
  recette, sans doublon, pendant que les libraires continuent de travailler sur eLib.
- Tant que la bascule n'est pas prononcée, la librairie de l'église est en **mode reprise** :
  l'équipe la consulte pour vérifier, mais rien ne peut y être saisi.
- Chaque passage produit un **rapport de contrôle** comparant eLib et Koinonia : stock par livre et
  par origine, chiffre d'affaires et sommes dues par jour, reversements cumulés et solde dû à
  Cité Royale, nombre d'éléments, écarts d'arrondi listés un par un.
- La **bascule** est un geste explicite et journalisé, refusé tant qu'un contrôle échoue. Ensuite
  la reprise est verrouillée pour cette église et eLib passe en lecture seule.
- Les vendeurs historiques sont rattachés à un compte de l'église quand une correspondance est
  validée à la main ; sinon leur prénom reste affiché comme « vendeur historique ». Aucun compte
  fictif n'est créé.
- Les commandes tenues dans le navigateur (référents) ne sont pas récupérables : elles doivent
  être soldées ou transmises avant la bascule.

### Lot 3 — Caisse

- Un membre de l'équipe **ouvre une session de caisse** (fond de caisse), rattachée si besoin à
  l'événement du culte. Plusieurs bénévoles vendent dans la même session, **chacun sous son
  compte** : chaque vente indique qui l'a faite.
- La caisse fonctionne en **plein écran**, au clavier (raccourcis) et à la douchette : ajout par
  code-barres, recherche, quantités, remise, pack.
- Une vente se règle avec **un ou plusieurs moyens de paiement** (espèces, carte, Wero, chèque…).
  Le système répartit automatiquement chaque livre vendu entre les origines (le stock le plus
  ancien d'abord, selon la priorité des origines) et calcule la somme due à chaque origine.
- À chaque vente, le vendeur peut noter la **typologie** de l'acheteur (genre, tranche d'âge,
  STAR ou non), sans aucun nom : ces données ne servent qu'aux statistiques.
- Une vente validée ne se modifie pas : une erreur se corrige par un **avoir** ou un mouvement
  inverse, jamais par une annulation silencieuse.
- Une vente envoyée deux fois (double clic, réseau instable) n'est enregistrée qu'une fois.
- La **clôture** de session compte les espèces, affiche l'écart et exige un motif s'il y en a un.
  Un responsable **valide la journée**.
- **Changer de vendeur** sur un PC de caisse partagé : un bouton « Changer de vendeur » de la
  caisse déconnecte le compte et ramène à la connexion, puis directement à la caisse. La session
  de caisse reste ouverte ; les ventes suivantes portent le nouveau compte.

### Lot 4 — Trésorerie de la librairie et statistiques

- L'écran de trésorerie de la librairie montre la somme due à chaque origine, les **reversements**
  effectués (à Cité Royale), les **mouvements de caisse** (dépôt en banque, retrait, fond) et les
  **règlements** reçus des églises clientes.
- La **trésorerie de l'église** voit apparaître ces flux sans double saisie (encaissements
  espèces et Wero, reversements, règlements), dans le respect des mois clôturés.
- Le **lien Metanoia** (synchronisation quotidienne des ventes) est repris tel quel.
- **Statistiques** : chiffre d'affaires par jour, par livre, par origine, par moyen de paiement,
  par typologie d'acheteur ; meilleures ventes ; stock dormant. Exports tableur et rapport A4.

### Lot 5 — Réservations et vitrine publique

- L'équipe prend une **réservation** au comptoir (nom, contact, livres) ; le fidèle est prévenu
  quand ses livres sont disponibles ; la réservation se transforme en vente à la remise.
- Une **vitrine publique** (sans connexion) montre le catalogue actif de l'église et permet de
  réserver, avec un consentement daté sur l'usage des données, une protection anti-robot et un
  débit limité. Une église sans librairie active répond « page non disponible ».
- Les réservations et leur journal sont **anonymisés 365 jours après leur clôture**,
  automatiquement.
- Aucun nom de client n'apparaît dans une notification ni dans l'historique des modifications.

### Lot 6 — Scanner sur téléphone

- Un membre de l'équipe, connecté sur son téléphone (application installée), **scanne** des livres
  avec l'appareil photo et constitue un panier.
- Le panier est envoyé à la caisse, qui le récupère en quelques secondes. Il est conservé même si
  le serveur redémarre.
- Le scanner sert aussi à consulter le stock d'un livre et à réceptionner.

### Lot 7 — Partage du catalogue et commandes entre églises

- La librairie d'une église **fournisseur** (Rennes) **ouvre son catalogue** à une église
  **invitée** (Vannes). Le partage se donne et se retire par un geste journalisé ; l'église
  invitée en est prévenue. Il va dans un seul sens.
- Dans l'église invitée, les Admins, Secrétaires et les membres de son propre département
  Librairie (les **référents**) voient le catalogue partagé : titre, auteur, couverture, prix,
  packs, et une **disponibilité indicative** (« disponible », « stock faible », « sur commande »),
  calculée avec un **seuil unique** réglé par la librairie fournisseur (ex. 3 exemplaires ou
  moins = « stock faible »).
  Ils ne voient jamais le stock exact, les origines, les ventes ni la trésorerie du fournisseur.
- Le référent **compose une commande** par sachet : pour chaque fidèle, ses livres, son nom complet
  et son téléphone. Il l'envoie.
- Le fournisseur reçoit la commande avec les quantités par titre et, par sachet, **le prénom et
  l'initiale du nom** (« Marie D. »). Le nom complet et le téléphone restent dans l'église invitée.
- Cycle : *Brouillon → Envoyée* côté invité ; *Reçue → En préparation → Prête* (ou partiellement,
  avec des lignes « Indisponible ») *→ Remise à l'église → Réglée* côté fournisseur. Annulation
  possible tant qu'elle n'est pas « Prête ».
- La remise compte chez le fournisseur comme **une vente à l'église cliente** : le stock, les
  sommes dues à Cité Royale et les statistiques en tiennent compte comme pour toute vente.
- Notifications : commande reçue (fournisseur) ; prête, indisponibilités, remise (référents).
- Une église invitée n'a pas besoin d'avoir sa propre librairie pour commander.
- Avoir accès au catalogue d'une autre église ne donne **aucun autre droit** dans cette église.

### Lot 8 — Recette et bascule

- L'équipe eLib recette sur des données réimportées, puis la bascule est prononcée (lot 2).
  La bascule n'attend pas le lot 7.

### Lot 8a — Ergonomie d'une librairie : vue client et vue gestionnaire (audit du 2026-12-03)

Audit des écrans après la reprise des données réelles d'eLib (ordinateur et téléphone), et
reprise de la conception d'eLib là où elle servait bien ses utilisateurs. La librairie a **deux
publics** : le **client** (la vitrine, un lieu où l'on flâne et choisit un livre) et le
**gestionnaire** (l'équipe, qui tient un fonds). Chacun a sa vue, toutes deux dans l'identité
visuelle de Koinonia.

**Vue client — la vitrine**

- En-tête au nom de l'église, grande zone de recherche (titre, auteur, ISBN) et **catégories en
  pastilles** ; « Disponibles seulement » à cocher ; nombre d'ouvrages affichés.
- **Deux modes de vue**, comme dans eLib : **Mosaïque** (couvertures en grand, l'objet livre
  d'abord) et **Liste** (vignette, titre, auteur, catégorie, extrait du résumé, prix). Le mode
  choisi est retenu sur l'appareil.
- Chaque livre montre sa couverture — à défaut, une **vignette portant son titre** —, sa
  catégorie, son auteur (« Pack » pour un pack), son prix et « Disponible » ou « Sur commande »
  (jamais de quantité, règle du lot 5). Un clic ouvre la **fiche du livre** (résumé complet,
  éditeur, ISBN) d'où l'on réserve.
- Le **panier de réservation** est toujours accessible (compteur en haut, panneau latéral sur
  ordinateur, feuille du bas sur téléphone) au lieu d'une section en bas de page.

**Vue gestionnaire — le catalogue**

- **Deux modes de vue** : **Tableau** (code, titre et auteur, catégorie, prix, stock, état ; tri
  par colonne) et **Couvertures** (grille, pour repérer d'un coup d'œil les fiches sans
  couverture). Mode retenu sur l'appareil.
- Filtres : recherche, **catégorie**, **état** (actifs, packs, retirés) et **complétude**, repris
  d'eLib : à compléter, sans ISBN, sans couverture, sans auteur ni éditeur, sans résumé, prix à
  0 €. Chaque fiche incomplète porte un repère « À compléter ».
- Stock disponible de chaque livre, avec la pastille « Stock faible ». Sur téléphone, une carte
  compacte par livre (couverture, titre, auteur, prix, stock), sans champ vide.

**Reprise et autres écrans**

- **Mode reprise lisible** : le bandeau dit en clair ce qui reste à faire (« 4 points à corriger
  dans eLib avant la bascule »). Aucun bouton d'écriture n'est proposé pendant la reprise ; à la
  place, « Indisponible pendant la reprise ». Rien n'aboutit plus à un refus après coup.
- **Réservations** : quand le livre réservé n'est pas désigné (réservation reprise d'eLib), le
  titre noté s'affiche dans « Livres ».
- **Caisse sur téléphone** : nom complet du vendeur, « Changer de vendeur » sur une ligne.
- **Statistiques** : raccourcis « Ce mois », « 12 derniers mois », « Depuis le début ».

### Lot 8b — Tableau de bord des statistiques, comme dans eLib (retour de recette du 2026-12-04)

Le responsable de la librairie retrouve les statistiques visuelles d'eLib : il croise
facilement les ventes selon l'âge, le genre, le moment du culte, la catégorie… « plus j'en mets,
plus j'ai de précisions ».

- **Moment de service** : à la caisse, le vendeur choisit le moment (« 1er Culte », « 2e Culte »,
  « Occasion spéciale », « En semaine / Autre »), retenu sur l'appareil et porté par chaque vente.
  La reprise d'eLib reprend le moment de chaque vente (à défaut celui de sa session) au lieu de
  l'ajouter à la note.
- **Acheteur** : genre Femme, Homme ou **Couple** ; tranches d'âge d'eLib (Enfant / Ado, Jeune
  adulte, Adulte, Senior). Les tranches chiffrées des premières ventes sont rangées dans ces
  quatre tranches. « Couple » et « Famille » d'eLib sont repris en « Couple ».
- **Vue d'ensemble** : indicateurs (chiffre d'affaires, part reversée, marge nette de l'église,
  stock valorisé, panier moyen) ; évolution du chiffre d'affaires par origine avec tendance et
  prévision de la période suivante (fourchette) ; valeur du stock ; répartition par origine ;
  « Qui repart avec un livre ? », « À chaque âge sa lecture », « Serviteurs S.T.A.R. »,
  « Comment ça règle au comptoir », catégories, maisons d'édition, moments, rythme de la
  semaine ; « Les coups de cœur » (podium avec couvertures, packs comptés pour un ou éclatés dans
  leurs livres) ; pouls des réceptions (vélocité depuis la dernière réception) ; stock faible avec
  autonomie estimée. Filtre « Moment » et granularité (Auto, Jour, Semaine, Mois).
- **Filtres croisés** : cliquer une valeur (genre, âge, origine, livre, jour…) filtre tout le
  tableau de bord ; les filtres actifs s'affichent en pastilles, retirables une à une ou
  ensemble.
- **Data Studio** : matrice croisée de deux dimensions (moment, âge, genre, S.T.A.R., catégorie,
  maison d'édition, paiement, origine, jour, mois) pour une mesure (chiffre d'affaires,
  exemplaires, marge, tickets, panier moyen, part du CA, taux de marge, part S.T.A.R., livres par
  panier), croisements prêts à l'emploi, inversion des axes, export CSV.
- Les tableaux détaillés, l'export tableur et le rapport A4 restent dans un onglet « Tableaux ».

### Lot 8c — Retours de recette du responsable (2026-12-04)

- **Lots de réception** : un réapprovisionnement se saisit en une fois, comme un **lot** : un nom
  (« Editheos Lyon — novembre »), une origine, une date, les livres reçus avec leur quantité (et,
  si on le connaît, leur coût), une note, et l'identifiant ou le lien de la pièce correspondante
  dans **Metanoia**. Le nom, la note et le lien Metanoia se complètent ensuite ; les livres et
  quantités ne changent plus (une erreur se corrige par un ajustement, comme une réception). La
  liste des réceptions se lit par lot ; une réception faite au scanner ou à l'unité reste
  possible et apparaît « Sans lot ». La reprise d'eLib regroupe en lots les réceptions de même
  date, même origine et même note.
- **Ventes par journée** : les ventes enregistrées hors session de caisse (historique d'eLib,
  qui n'avait pas de sessions) se lisent **journée par journée** dans l'écran Ventes, avec la
  recette du jour, ses moyens de règlement et le **lien Metanoia de la journée**. Une session de
  caisse montre aussi le lien Metanoia de son jour. Le lien se note là où la trésorerie de la
  librairie le permet déjà, et avec les mêmes droits.
- **Thème** : le champ jusque-là appelé « Catégorie » s'appelle **Thème** partout (catalogue,
  vitrine, statistiques, Data Studio). « Pack » est déjà porté par le livre lui-même ; la reprise
  d'eLib vide donc « Standard » et « Pack » et ne garde que les vrais thèmes. Un livre sans
  thème s'affiche « Sans thème », à classer plus tard.
- **Vitrine, stock bas** : toujours sans quantité exacte ; quand le stock d'un livre disponible
  descend à son seuil de stock faible ou en dessous, la vitrine indique « Plus que N ».

### Lot 8d — La librairie à portée de main (2026-12-05)

Retour du responsable : « le lien de la librairie est un peu caché » — rangée dans Ressources,
dépliée sur ordinateur, sous « Plus » sur téléphone, absente de l'Accueil.

- **Carte « Librairie » sur l'Accueil**, pour qui a déjà accès à la librairie : l'état de la
  caisse (« Ouverte depuis 9 h 40 » avec « Aller à la caisse », ou « Fermée » avec « Ouvrir la
  caisse ») pour qui vend, puis ce qui attend une action, chacun avec son nombre et lié à son
  écran : réservations à traiter, commandes à préparer, ajustements à relire, journées de caisse
  à valider (ces deux derniers pour les responsables). Une ligne à zéro n'apparaît pas ; sans
  caisse à tenir ni rien à faire, pas de carte. Les nombres respectent les droits de chaque
  écran, et rien n'est affiché en mode reprise qui inviterait à écrire.
- **Raccourci « Librairie »** parmi les raccourcis de l'Accueil pour l'équipe Librairie (même
  règle que les autres équipes : navette, Vie des STAR…).
- **Recherche (⌘K)** : les écrans de la librairie auxquels la personne a droit (Caisse,
  Scanner, Catalogue, Stock…) se trouvent directement, sous « Ressources · Librairie ».
- Rien ne change dans le menu, ni dans la barre du bas, ni dans les droits : on montre
  seulement ce que la personne voit déjà.

### Lot 8e — Série et tome, recherche par titre au scanner (2026-12-05)

Retour du responsable après la bascule : « on ne peut pas reposer seulement sur le code-barre
parce que certains livres n'en ont pas […] il faudrait qu'au moins le tome soit visible, que ce
soit dans cette recherche, le catalogue et autre. Le nom de la série aussi. Sinon, seule la
couverture permet de faire la différence. »

- Un livre a une **série** et un **tome** (un numéro, « Tome 2 », ou une édition : « AT+NT »,
  « Junior », « Workbook »…), saisis sur sa fiche. Les livres repris d'eLib les retrouvent : le
  tome ajouté à la fin du titre et la série rangée dans le sous-titre en sont retirés.
- Partout où l'équipe choisit ou lit un livre — caisse, scanner, catalogue (tableau et
  couvertures), stock, réservations, commandes entre églises, vitrine — le **tome reste visible**
  même quand le titre est coupé, et la **série** s'affiche avec le titre. Dans les textes
  (historique des ventes, statistiques, exports, emails), le titre est suivi du tome.
- La recherche trouve un livre par sa série et par son tome, comme par son titre ou son auteur.
- **Scanner** : en plus du code, on cherche un livre par son **titre, sa série ou son auteur** ;
  les résultats montrent couverture, série et tome pour départager les volumes.

### Lot 8f — Profil de l'acheteur, scanner fiable, connexion rapide à la caisse (2026-12-06)

Retours du responsable : « on a besoin des champs de profil pour avoir les stats de vente »,
« un layout full screen, plus adapté au mobile », « la caméra se lance et ne scanne pas », et
« plutôt que de me réauthentifier, linker mon compte à la session de l'ordinateur en flashant un
QR code ». Objectif : des statistiques **filtrables et fiables**, sans doublon de saisie.

- **Un seul endroit pour le profil** : il se note à l'**encaissement**, au moment où la vente se
  fait et où l'acheteur est devant le vendeur — pas sur le panier du téléphone (essayé puis
  retiré : deux saisies concurrentes, et une vente qui fusionne deux paniers n'a qu'un acheteur).
  Il passe **en tête** de la fenêtre d'encaissement, en pastilles d'un toucher (« Non renseigné »
  par défaut : rien n'est deviné).
- **Tranches d'âge bornées, communes à Koinonia** : moins de 18 ans, 18–35 ans, 35–65 ans, plus
  de 65 ans — affichées par leurs bornes, pour que deux bénévoles classent le même acheteur de la
  même façon. Les mêmes bornes valent pour l'intégration (dossier d'accueil, « Rejoindre »,
  statistiques, export), décision du 2026-12-06. Les anciennes tranches chiffrées (18–25, 26–35,
  36–50, 51–65) sont reclassées sans perte et disparaissent ; « Senior » d'eLib (« 60+ ») est lu
  « Plus de 65 ans ». Les demandes de rendez-vous pastoral proposent aussi ces quatre tranches
  (leurs anciennes tranches 18-20, 21-30… restent lisibles dans le texte des demandes passées).
- **Genre** : Femme ou Homme. « Couple » n'est pas un genre : il n'est plus proposé, mais les
  ventes passées (dont « Couple » et « Famille » d'eLib) le gardent et les statistiques le
  montrent encore.
- **Scanner plein écran**, comme la caisse : « Quitter », le mode en haut, l'envoi du panier en
  bas ; sur ordinateur ou tablette, la recherche à gauche, le panier, le stock ou la réception à
  droite. Un cadre de visée guide la lecture.
- **Lecture des codes-barres fiable** : le code se lit aussi tenu en travers, en lumière faible
  ou un peu flou ; un code mal lu n'est jamais ajouté (clé de contrôle EAN).
- **Connexion rapide à la caisse** ([ADR-0037](../../docs/adr/0037-connexion-rapide-caisse-qr.md)) :
  « Changer de vendeur » affiche un **QR code** ; le bénévole suivant le lit avec l'appareil photo
  de son téléphone, déjà connecté à Koinonia, voit à qui la caisse passera et confirme ; la
  caisse s'ouvre à son nom pour 12 h, sans repasser par Google. Code valable 2 minutes, à usage
  unique, inutilisable sans l'ordinateur qui l'a affiché ; réservé à qui peut vendre dans
  l'église ; journalisé. Sans téléphone, se reconnecter avec Google reste proposé. Limité à la
  caisse de la librairie.
- **Démarrer la caisse quand personne n'est connecté** : un responsable **enregistre une fois**
  l'ordinateur de la caisse comme poste (Paramètres › Postes de caisse, avec un nom). Le **lien de
  démarrage** (adresse de Koinonia suivie de `/caisse`), mis en favori ou en page d'accueil du
  navigateur, affiche alors directement le QR sur ce poste ; le vendeur le lit et confirme, et la
  caisse s'ouvre à son nom. Sur un ordinateur non enregistré, le lien propose seulement de se
  connecter avec Google. Les responsables voient les postes enregistrés et en retirent un (poste
  volé, ordinateur remplacé).

### Lots 9 et suivants

- Caisse **hors ligne** au culte (coupure de réseau), relecture des ajustements si différée,
  lecture de **factures fournisseurs** par reconnaissance de texte, questions et actions par
  l'**assistant IA** (stock d'un titre, ventes du jour, commandes à préparer).

## Critères d'acceptation

### Lot 0

- [ ] La fonction de département « Librairie » peut être attribuée à un département dans l'écran
      des fonctions de département, comme les fonctions existantes.
- [ ] Un membre (fiche STAR liée) du département Librairie voit l'entrée « Librairie » dans
      l'espace Ressources, sur ordinateur (barre latérale) et sur mobile (panneau « Plus »).
- [ ] Un responsable ou adjoint du département Librairie la voit aussi.
- [ ] Un Admin, une Secrétaire et un Comptable de l'église la voient, même sans département
      Librairie.
- [ ] Un STAR, un Resp. département, un Ministre, un Faiseur de Disciples, un Reporter et un
      Référent soins pastoraux hors équipe ne la voient ni dans la navigation, ni dans la recherche
      ⌘K, et l'adresse directe leur répond comme une page inexistante.
- [ ] Le Ministre du ministère qui porte le département Librairie, sans en être membre ni
      responsable, ne la voit pas.
- [ ] Chaque personne ne voit que les cartes de l'accueil Librairie correspondant à ses droits
      (tableau « Utilisateurs concernés ») ; avec une seule carte, elle arrive sur l'écran
      directement.
- [ ] Une personne retirée du département Librairie perd l'accès à sa page suivante.
- [ ] Les droits sont évalués dans l'église courante : un rôle dans une autre église ne donne rien.
- [ ] Avec la librairie désactivée pour l'instance, aucune entrée n'apparaît et toutes ses adresses
      répondent comme inexistantes.
- [x] Le guide utilisateur et la matrice des droits documentés décrivent les nouveaux droits.

### Lots suivants (critères de haut niveau, affinés au plan de chaque lot)

- [ ] Aucun écran ni aucune action de la librairie n'est accessible sans droit (fin de l'accès
      libre d'eLib).
- [ ] Chaque vente indique le compte qui l'a faite.
- [ ] Le stock affiché est toujours égal à : réceptions + ajustements − ventes, par livre et par
      origine.
- [ ] Une vente répartie sur plusieurs moyens de paiement et plusieurs origines donne des sommes
      dues exactes au centime ; une même vente envoyée deux fois n'est comptée qu'une fois.
- [ ] Une erreur se corrige toujours par un mouvement visible (ajustement, avoir), jamais par
      effacement.
- [ ] Après la reprise, le rapport de contrôle ne montre aucun écart sur le stock, le chiffre
      d'affaires par jour, les sommes dues et le solde dû à Cité Royale ; la bascule est refusée
      sinon.
- [ ] Rejouer la reprise ne crée aucun doublon.
- [ ] Une église invitée ne voit jamais le stock exact, les origines, les ventes ni la trésorerie
      du fournisseur ; le fournisseur ne reçoit jamais le nom complet ni le téléphone d'un fidèle
      d'une autre église.
- [ ] Les réservations et commandes sont anonymisées 365 jours après leur clôture ; aucun nom de
      client n'apparaît dans une notification ni dans l'historique.
- [ ] Les flux de la librairie apparaissent dans la trésorerie de l'église sans double saisie et
      ne peuvent pas être datés dans un mois clôturé.

### Lot 8a

- [ ] La vitrine propose les modes Mosaïque et Liste, retenus sur l'appareil ; recherche,
      pastilles de catégorie et « Disponibles seulement » filtrent la liste ; aucune quantité
      n'est affichée.
- [ ] Un livre sans couverture est représenté par une vignette portant son titre (vitrine et
      catalogue).
- [ ] La fiche d'un livre de la vitrine montre résumé, éditeur et ISBN, et permet de réserver ;
      le panier est accessible depuis tout l'écran, sur ordinateur et sur téléphone.
- [ ] Le catalogue propose les modes Tableau et Couvertures ; il se filtre par catégorie, état
      et complétude, montre le stock de chaque livre et se trie par colonne.
- [ ] Pendant la reprise, aucun écran de la librairie ne propose un geste d'écriture ; le
      bandeau indique en clair le nombre de points à corriger avant la bascule.
- [ ] Une réservation reprise sans livre désigné montre le titre noté dans « Livres ».
- [ ] Sur un écran de 360 px, l'en-tête de la caisse montre le nom complet du vendeur et le
      bouton « Changer de vendeur » sur une ligne.
- [ ] Les statistiques proposent les raccourcis « Ce mois », « 12 derniers mois » et « Depuis
      le début ».
- [ ] Les écrans de la librairie et la vitrine (deux modes) passent le contrôle d'accessibilité
      du harnais de bout en bout (WCAG 2 A et AA), sur ordinateur et sur téléphone ; un STAR sans
      lien avec la librairie y reçoit « introuvable ».

### Lot 8b

- [x] La caisse propose le moment de service, retenu sur l'appareil, et le genre « Couple » ;
      les tranches d'âge sont celles d'eLib ; la reprise range moment, couple et tranches.
- [x] La vue d'ensemble montre indicateurs, évolution avec tendance et prévision, origines,
      publics, catégories, éditeurs, moments, jours, coups de cœur, pouls des réceptions et stock
      faible ; cliquer une valeur filtre tout, les filtres actifs se retirent en pastilles.
- [x] Le Data Studio croise deux dimensions pour une mesure, avec croisements prêts à l'emploi
      et export CSV.
- [x] Les graphiques suivent le thème clair et sombre, et l'écran reste lisible sur téléphone.

### Lot 8c

- [x] Une réception se saisit en lot (nom, origine, date, livres, note, lien Metanoia) ; le lot
      se complète ensuite sans toucher aux quantités ; la liste se lit par lot ; la reprise
      regroupe les réceptions d'eLib.
- [x] L'écran Ventes montre les ventes hors session journée par journée, avec recette,
      règlements et lien Metanoia ; une session montre le lien de son jour.
- [x] « Catégorie » devient « Thème » à l'écran ; la reprise vide « Standard » et « Pack ».
- [x] La vitrine affiche « Plus que N » sous le seuil de stock faible, jamais la quantité
      au-dessus.

### Lot 8d

- [ ] Une personne de l'équipe Librairie voit sur l'Accueil une carte « Librairie » avec l'état
      de la caisse et ce qui attend une action, chaque ligne menant à son écran.
- [ ] La carte n'apparaît pas à qui n'a aucun accès à la librairie, ni sans caisse à tenir ni
      rien à faire ; elle ne montre jamais un nombre d'un écran interdit.
- [ ] L'équipe Librairie a un raccourci « Librairie » sur l'Accueil.
- [ ] La recherche trouve « Caisse », « Scanner », « Catalogue »… pour qui y a droit, et
      seulement pour lui.

### Lot 8e

- [x] La fiche d'un livre porte une série et un tome, modifiables ; les livres repris d'eLib les
      retrouvent, et leur titre ne porte plus le tome.
- [x] Le tome reste visible sur téléphone dans la caisse, le scanner, le catalogue, le stock, les
      réservations, les commandes et la vitrine, même pour un titre long.
- [x] Chercher « Tome 2 » ou le nom d'une série trouve les livres concernés.
- [x] Au scanner, un livre sans code se trouve par son titre et s'ajoute au panier, au stock ou à
      la réception comme un livre scanné.

### Lot 8f

- [x] L'encaissement propose en tête le genre (Femme, Homme), la tranche d'âge (moins de 18 ans,
      18–35, 35–65, plus de 65 ans) et STAR en un toucher ; « Non renseigné » par défaut.
- [x] Les statistiques et le Data Studio n'affichent plus que ces quatre tranches ; les ventes
      enregistrées avec une ancienne tranche chiffrée y sont rangées ; « Couple » reste lisible
      sur les ventes passées.
- [x] Le dossier d'accueil de l'intégration affiche les mêmes bornes d'âge.
- [x] Le scanner occupe tout l'écran du téléphone, avec « Quitter » et l'envoi du panier en bas.
- [x] Un code-barres tenu en travers, en lumière faible ou légèrement flou est lu.
- [x] « Changer de vendeur » affiche un QR ; confirmé depuis le téléphone d'un vendeur de
      l'église, l'ordinateur s'ouvre à son nom ; un code expiré, déjà servi, ou lu par un compte
      sans accès à la caisse n'ouvre rien.
- [x] Un responsable enregistre l'ordinateur comme poste de caisse ; sans personne connecté, le
      lien de démarrage y affiche un QR qui ouvre la caisse au nom du vendeur qui confirme ; sur
      un ordinateur non enregistré ou retiré, il ne propose que la connexion Google.
- [ ] Recette sur téléphone réel (Android et iPhone) : lecture des codes-barres et connexion
      rapide, depuis « Changer de vendeur » et depuis le lien de démarrage.

## Hors périmètre

- Une église invitée qui tiendrait **sa propre caisse sur le stock du fournisseur** (dépôt déporté).
- Faire de Cité Royale (ou d'une autre origine) une église de Koinonia : une origine reste un
  fournisseur nommé.
- Le **paiement en ligne** sur la vitrine : la vitrine réserve, elle n'encaisse pas.
- L'annulation par retour arrière (*undo*) d'eLib : remplacée par les mouvements inverses.
- Les **prénoms de caisse sans compte** et l'appairage de téléphones d'eLib : chaque vendeur se
  connecte avec son compte (au besoin par la connexion rapide du lot 8f, qui ouvre une session de
  son compte, jamais un vendeur anonyme).
- Lot 8f : la connexion rapide par QR code **ailleurs qu'à la caisse** (page de connexion, autres
  écrans) — voir ADR-0037.
- Un douzième espace de navigation : la librairie est un bloc de l'espace Ressources.
- Les parcours guidés d'eLib comme écran : leur contenu rejoint le guide utilisateur et l'assistant.
- Lot 8b : la **question en langage naturel** du Data Studio d'eLib (l'assistant de Koinonia
  répond déjà aux questions) ; la fenêtre de statistiques d'un livre, remplacée par le filtre
  « Livre » qui recentre tout le tableau de bord ; la courbe de stock sur un second axe du
  graphique d'évolution (graphique séparé, un seul axe par graphique) ; la carte en mosaïque des
  maisons d'édition (barres classées, plus lisibles).

## Questions ouvertes

- Changer de vendeur : **bouton dédié** (tranché le 2026-12-02, lot 3).
- Stock faible : **seuil unique** par librairie fournisseur (tranché le 2026-12-02, lot 7).
- Source des données d'eLib : **export de la base v2** (dump SQL remis par l'équipe eLib, tranché le
  2026-12-03, lot 2). Âges « Jeune adulte » et « Adulte » repris tels quels. Un code-barres **partagé** par plusieurs livres
  (erreur ou choix d'éditeur, confirmé par l'équipe le 2026-12-04, accepté par eLib) est gardé
  par chaque livre et seulement signalé ; à la saisie, le catalogue avertit, et la caisse et le
  scanner demandent lequel des livres est vendu ou scanné.
- L'**ADR-0036** est rédigé au lot 0 en statut *Proposé* et accepté au plan du lot 7 (commande créée par une église et traitée par une autre,
  avec répartition des données personnelles par côté), appuyé sur l'ADR-0010.
