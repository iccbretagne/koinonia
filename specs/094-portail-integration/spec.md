# Spec — Portail d'accueil des nouveaux arrivants et guide du conseiller

- **Numéro** : 094
- **Statut** : Implémentée
- **Créée le** : 2026-11-28
- **Compléments validés le** : 2026-11-28 (rendez-vous de la semaine, prise de contact, guide du conseiller, direction artistique)
- **Branche suggérée** : `feat/portail-integration`

> ⚠️ Cette spec décrit **QUOI** et **POURQUOI**, jamais **COMMENT**.
> Aucun nom de table, de librairie, d'endpoint ou de composant ici. Le technique va dans `plan.md`.

## Contexte & problème

Une personne qui arrive à l'église n'a pas de point d'entrée unique pour la découvrir. Les
informations sont dispersées entre les présentations des rencontres d'intégration, les affiches,
les groupes WhatsApp et les sites. Le ministère de l'intégration ne peut rien publier ni corriger
sans un développeur.

Koinonia sait déjà **recueillir** une personne (formulaire « Rejoindre une famille ») et la
**suivre** (dossiers d'intégration, bergers, parcours, relances, statistiques). Il manque la
**porte d'entrée** : un portail public, chaleureux, consultable sans compte depuis un QR code
permanent, que l'équipe d'intégration administre elle-même.

Principes à préserver : personne ne reste seul ; l'humain reste au cœur ; le numérique facilite la
connexion ; le ministère est autonome ; un nouveau accède aux ressources sans friction.

ICC Rennes est l'église pilote. Rien d'ICC Rennes n'est figé dans l'application : chaque église a
son propre portail.

### Place par rapport à l'existant

| Rôle | Où |
|---|---|
| Informer, présenter, donner envie | **Portail** (cette spec) |
| Recueillir les coordonnées | Formulaire « Rejoindre une famille » **existant** |
| Suivre et accompagner | Espace Intégration **existant** |

Le portail ne crée **aucune seconde file de suivi**.

## Utilisateurs concernés

- **Visiteur ou nouveau arrivant, sans compte** : consulte le portail, puis choisit une démarche.
- **Équipe d'intégration** (membres d'un département d'Intégration de l'église, quel que soit leur
  rôle, STAR compris) : prépare les contenus du portail.
- **Responsables de l'intégration** (responsables de ce département), **Admin**, **Super Admin**,
  **Secrétaire** : tout ce qui précède, et **publient** le portail.
- **Conseillers** (équipe d'intégration, équipe MSDP, bergers et co-bergers) : lisent le guide.
- Les autres rôles n'ont aucun droit nouveau.

## Comportement attendu

### Le portail public

- Chaque église a une **adresse permanente** et lisible, de la forme
  `…/bienvenue/<nom-court-de-l'église>`.
- Il se consulte sans compte, sans application à installer et sans bandeau de cookies.
- Il a la même adresse et les mêmes contenus sur téléphone, tablette et ordinateur. La mise en
  page s'adapte : blocs empilés sur téléphone, grilles et bandeaux sur grand écran.
- Il est chargé rapidement, utilisable au clavier et au lecteur d'écran (objectif WCAG 2.2 AA), et
  respecte la préférence « réduire les animations ».
- Il porte l'identité de **l'église** (logo, couleurs, photos), avec un contrôle de lisibilité des
  couleurs choisies.
- Tant qu'il n'a pas été publié, ou s'il est retiré, l'adresse affiche une page « non disponible »
  qui ne dit pas pourquoi. Une église inconnue répond la même chose.

### Les blocs

L'équipe compose le portail avec des **blocs** qu'elle ajoute, modifie, duplique, réordonne,
masque ou supprime :

- **Bienvenue** : logo, image de couverture, titre, accroche, un ou deux boutons ;
- **Découvrir notre église** : histoire, vision, valeurs, équipe pastorale, sous forme de textes,
  cartes et contenus dépliables ;
- **Rejoindre une famille** : un bouton principal vers le formulaire existant, et un lien secondaire
  vers le site des Familles ;
- **Chaîne WhatsApp** : un bouton mis en avant vers la chaîne WhatsApp de l'église, avec un texte
  libre. C'est là que vivent l'actualité, les changements et les invitations ;
- **Restons connectés**, **Ressources**, **Besoin d'accompagnement** : liens, contacts publics
  autorisés, et boutons vers les démarches existantes (rendez-vous pastoral, service) ;
- **Contenu libre** : texte mis en forme, images, galerie, questions fréquentes, boutons, bannière.

La composition initiale proposée à une église neuve est modifiable en entier.

### Préparer, prévisualiser, publier

- Les modifications se font sur un **brouillon**. Le public ne voit que la dernière version
  **publiée**.
- La **prévisualisation** du brouillon est privée et montre trois tailles : téléphone, tablette,
  ordinateur. Elle rend exactement ce que verra le public.
- **Publier** est un geste explicite. Le portail indique qui a publié et quand, et signale des
  modifications non publiées.
- Les images sont déposées depuis l'éditeur, avec un texte alternatif obligatoire.

### Adresse et QR code

- L'équipe copie l'adresse et télécharge le **QR code** en image haute définition (PNG) et, si
  possible, en dessin vectoriel (SVG).
- Le QR code et l'adresse **ne changent jamais** avec les contenus, les horaires, les blocs, les
  liens ou les publications.
- Si le nom court de l'église change un jour, l'ancienne adresse continue de mener au portail.
- Consulter le portail ou scanner le QR code ne crée **aucune** fiche personne et ne compte pas
  comme un accueil.

### Chaîne WhatsApp

- Le portail **ne tient pas de calendrier** : il présente le rythme habituel (voir Rendez-vous de
  la semaine) et renvoie vers la chaîne WhatsApp pour l'actualité et les changements.
- Chaque église saisit son propre lien. Sans lien, le bloc n'apparaît pas au public et l'éditeur le
  signale.
- Le lien s'ouvre sans compte Koinonia ; le portail ne transmet aucune donnée du visiteur.

### Pilotage par l'assistant IA

Une personne qui a connecté son assistant IA à Koinonia, et qui a autorisé les actions, peut gérer
le portail en conversation, avec **exactement les droits de l'écran** :

- **Lire** : le portail (contenus, thème, état de publication, adresse publique, démarches
  indisponibles), les blocs possibles et les images déjà déposées ;
- **Modifier le brouillon** : thème, pages, blocs (ajouter, modifier, dupliquer, déplacer, masquer,
  supprimer), un par un ou plusieurs d'un coup ;
- **Images** : ajouter (texte alternatif obligatoire) ou supprimer ; à défaut d'envoi direct,
  obtenir l'adresse de l'écran du portail pour les déposer ;
- **Publier ou retirer**, si la personne a le droit de publier.

Chaque action se fait en deux temps : un résumé, puis la confirmation explicite. Si le portail a
changé entre les deux, l'action est refusée.

**Guide du conseiller** : les mêmes personnes qui le rédigent à l'écran peuvent, par leur
assistant IA, lire sa structure et ses chapitres, ajouter, modifier et réordonner dans le
brouillon, gérer images et documents, prévisualiser et publier après confirmation.

L'assistant n'accède **jamais** aux demandes d'intégration, aux dossiers ni aux coordonnées des
nouveaux, et ne modifie pas le texte d'information sur les données.

### Aide et documentation

- **Assistant virtuel de l'application** : il répond aux questions sur le portail, sur le guide du conseiller (où le lire, comment le rédiger, selon les droits), sur les intentions de contact (où le trouver,
  comment modifier un bloc, ajouter une image, prévisualiser, publier, retirer, télécharger le QR
  code, saisir le lien de la chaîne WhatsApp), sur le consentement et le texte d'information, et sur
  le pilotage par assistant IA. Chacun ne reçoit que ce qui correspond à ses droits : un membre de
  l'équipe apprend à préparer, pas à publier ; les autres obtiennent un refus.
- **Guide utilisateur** : une rubrique sur le portail, pour l'équipe d'intégration et ceux qui
  publient.
- **Documentation du projet** : droits, mise en service, exploitation et retour arrière.

### Démarches

- Les boutons du portail mènent aux parcours **existants** : rejoindre une famille, demander un
  rendez-vous, servir, ou un formulaire de l'église.
- Toute coordonnée de nouveau est saisie dans le formulaire « Rejoindre une famille » existant.
  Les demandes continuent d'arriver dans les dossiers d'intégration, sans changement.
- Le formulaire existant reçoit une **information sur l'usage des données** et une **case de
  consentement explicite**, obligatoire pour envoyer (voir Données personnelles).

### Scénario principal

1. Un dimanche, une personne scanne le QR code de la carte d'accueil.
2. Le portail de son église s'affiche : bienvenue, découverte de l'église, chaîne WhatsApp, famille,
   ressources.
3. Elle touche « Suivre la chaîne WhatsApp » pour recevoir les horaires et les invitations.
4. Elle touche « Rejoindre une famille », remplit le formulaire, coche le consentement et l'envoie.
5. Sa demande apparaît dans les dossiers d'intégration, comme aujourd'hui.

### Scénario de l'équipe

1. Un membre de l'équipe modifie un texte et ajoute une photo. Il prévisualise sur les trois
   tailles.
2. La page publique n'a pas changé. Un responsable publie.
3. La page publique est à jour, avec la même adresse et le même QR code.

### Cas limites

- **Formulaire ou démarche indisponible** (fonction désactivée, formulaire clos) : le bouton
  n'apparaît pas sur le portail, et l'éditeur le signale à l'équipe.
- **Deux églises** : aucun contenu, image, brouillon d'une église n'est visible ou
  modifiable depuis l'autre.
- **Bloc vide** : il n'apparaît pas au public.
- **Adresses privées** (familles, responsables) : jamais publiées par le portail de lui-même ; seuls
  les contacts saisis volontairement comme publics y figurent.

## Rendez-vous de la semaine

La chaîne WhatsApp reste la référence pour l'actualité et les changements. Le portail présente
néanmoins le **rythme habituel** de l'église, en contenu éditorial : nom, jour, horaire (texte
libre), description facultative, pictogramme ou image, lien facultatif. Il ne s'agit **pas** d'un
calendrier : aucune récurrence, aucune suspension, aucun calcul de date. Un appel à suivre la
chaîne WhatsApp accompagne la liste.

## Direction artistique

Une maquette fournie le 2026-11-28 sert de référence d'expérience, non au pixel près : page
immersive et chaleureuse, compositions variées (jamais une pile de blocs identiques), photos de
l'église, titres forts, appels à l'action clairs, animations légères respectant « réduire les
animations », mise en page propre au grand écran.

Enchaînement de référence : bandeau de bienvenue (« Bienvenue dans la famille ! », bouton
« Gardons le lien ») ; « Découvrons-nous » (deux cartes égales, *Faisons connaissance* et
*Grandissons ensemble*, sans ordre ni prérequis, lien possible vers un support public) ; « Vivons
notre foi ensemble » (rejoindre une Famille, trouver une Famille d'Impact, grandir dans ma foi,
trouver ma place) ; la semaine de l'église ; chaîne WhatsApp ; « Restons connectés » ; bandeau
final « Personne ne devrait rester seul ».

Couleurs, polices, logo, textes et photos sont **ceux de l'église** et se saisissent dans
l'éditeur : rien d'ICC Rennes n'est figé. Le logo officiel n'est jamais redessiné. Les photos de
la maquette sont illustratives. « Grandir dans ma foi » mène à une page du portail ou à un lien :
il n'existe pas de démarche PCNC dans Koinonia.

Les libellés des boutons sont libres et indépendants de leur destination ; plusieurs boutons
peuvent mener à la même démarche.

## Prise de contact

Le formulaire existant reste le **seul** recueil. Une église peut activer le **choix de
l'intention** (désactivé par défaut : rien ne change ailleurs) :

| Intention | Formulaire | Suivi |
|---|---|---|
| Découvrir l'église | pas de recherche de famille, messages neutres | sans famille obligatoire |
| Être accompagné | idem | sans famille obligatoire |
| Rejoindre une Famille | comme aujourd'hui | comme aujourd'hui |

Aucune intention n'entraîne d'affectation automatique. Le portail peut préremplir l'intention.

Pour les deux premières intentions, l'équipe peut marquer la demande **« contactée » sans famille
ni berger**, la clore par **« Accompagnement terminé »** (compté à part des abandons) et
l'**affecter plus tard** à une famille si la personne le souhaite. Les relances et la mise en
attente restent possibles. Les demandes existantes et celles sans intention ne changent pas.

## Guide du conseiller

Base de connaissances **interne**, ouverte depuis l'espace Intégration, sans aucun suivi de
personne.

| Qui | Lire | Rédiger, gérer les ressources, publier |
|---|---|---|
| Équipe d'intégration, équipe MSDP, bergers et co-bergers | oui | non |
| Responsables de l'intégration, Admin, Super Admin, Secrétariat | oui | oui |
| Autres comptes, public | non | non |

- **Rédaction** : chapitres et sous-chapitres ajoutés, renommés, réordonnés, masqués ; textes
  enrichis, images, liens, vidéos **par lien**, documents **PDF**, listes à cocher, versets,
  messages à copier (WhatsApp, relance), liens vers des supports Canva et vers des écrans de
  Koinonia. Brouillon, aperçu et publication, comme le portail.
- **Consultation** : page d'accueil, sommaire, navigation par chapitre, lien direct vers un
  chapitre, recherche dans les contenus, date de dernière publication, lisible sur téléphone.
  Les cases cochées ne sont pas enregistrées.
- **Structure initiale**, entièrement modifiable : Notre mission ; Accueillir un nouveau ; Animer
  les rencontres (*Faisons connaissance*, *Grandissons ensemble*, non numérotées) ; Accompagner et
  orienter ; Assurer le suivi ; Maîtriser Koinonia ; Ressources pratiques. Les contenus seront
  rédigés avec le ministère ; seules les procédures qui correspondent au fonctionnement réel sont
  préremplies.
- **Séparation stricte** : brouillon, publication, images, documents et liens du guide ne sont
  jamais accessibles par le portail ou sans droit, y compris par lien direct ; aucune indexation.
  Une église ne voit jamais le guide d'une autre.
- **Pas de coordonnée personnelle** dans le guide (« Contacts utiles » : adresses et canaux de
  fonction), car l'assistant IA d'un responsable transmet ce qu'il lit à son fournisseur. L'éditeur
  le rappelle.
- **Canva** : Koinonia protège l'affichage du lien, pas le support lui-même ; son partage se règle
  dans Canva.

## Données personnelles

- La demande d'intégration révèle une appartenance ou un intérêt religieux : c'est une **donnée
  sensible** (RGPD art. 9). Base envisagée : art. 9.2.d (organisme à but religieux, personnes en
  contact régulier, aucune transmission à l'extérieur sans consentement), complétée d'un
  **consentement explicite** à l'envoi du formulaire, daté et conservé avec la demande.
- L'information affichée dit qui traite les données, pourquoi, qui y accède, combien de temps, et
  comment demander l'accès, la rectification ou l'effacement. Son texte est propre à chaque église,
  avec un texte par défaut.
- Les demandes **déjà enregistrées** ne sont pas modifiées ni supprimées par cette fonctionnalité.
- Le portail lui-même ne collecte rien et ne suit pas les visiteurs.

**À faire relire par l'église avant la mise en production.** Cette spec ne tranche pas le droit.

Conservation : la durée de 24 mois sans activité est **annoncée** dans le texte d'information, sans
suppression automatique dans ce MVP : le texte par défaut ne prétend pas à une suppression automatique et dit que la suppression se demande. L'église désigne qui efface les demandes à l'échéance. Le texte par défaut ne publie **aucune adresse email** (le champ du secrétariat est interne) : « contactez le secrétariat de l'église » ; l'église ajoute un contact dans son propre texte. Il énumère les données (dont appel au salut et message de soin pastoral) et mentionne le service public d'adresses (api-adresse.data.gouv.fr) et la vérification anti-robots Cloudflare.

## Critères d'acceptation

- [ ] Une église dispose de son portail à une adresse permanente, consultable sans compte.
- [ ] Il est complet et lisible sur téléphone, tablette et ordinateur, sans défilement horizontal.
- [ ] Le QR code se télécharge en PNG haute définition et reste identique après modifications et
      publications.
- [ ] L'équipe ajoute, modifie, duplique, réordonne, masque et supprime des blocs.
- [ ] Une image ne peut pas être publiée sans texte alternatif.
- [ ] La prévisualisation montre trois tailles et le même rendu que le public.
- [ ] Une modification non publiée n'apparaît jamais au public.
- [ ] Seules les personnes habilitées modifient, et seules les personnes habilitées publient ;
      le serveur refuse les autres.
- [ ] Le lien de la chaîne WhatsApp est propre à chaque église ; sans lien, aucun bouton n'est
      affiché au public.
- [ ] Les boutons de démarche mènent aux parcours existants ; une demande envoyée depuis le portail
      apparaît dans les dossiers d'intégration.
- [ ] Le formulaire d'intégration ne s'envoie pas sans consentement, et affiche l'information sur
      les données.
- [ ] Consulter le portail ne crée aucune donnée nominative.
- [ ] Les données de deux églises sont strictement isolées (test dédié).
- [ ] Par l'assistant IA, une personne lit et modifie le portail, gère ses images, le publie et le
      retire selon ses droits de l'écran ; rien n'est enregistré avant confirmation.
- [ ] Aucun outil de l'assistant ne donne accès à une demande ou à un dossier d'intégration.
- [ ] L'assistant virtuel répond aux questions sur le portail selon les droits de la personne, et ne
      propose rien quand la fonctionnalité est désactivée.
- [ ] Le guide utilisateur et la documentation du projet décrivent le portail.
- [ ] La fonctionnalité peut être désactivée sur l'instance sans effet sur le reste, et
      indépendamment des sites d'événement de la billetterie.
- [ ] Aucune régression sur les sites d'événement, le formulaire d'intégration et les dossiers.

## Critères d'acceptation complémentaires

- [ ] Un responsable présente et modifie les rendez-vous de la semaine sans intervention technique.
- [ ] Les libellés des boutons du portail sont libres.
- [ ] Une personne demande à découvrir ou à être accompagnée sans recherche ni affectation de
      famille ; l'équipe la marque contactée et clôt l'accompagnement sans famille.
- [ ] Une église qui n'active pas le choix d'intention ne voit aucun changement, hormis le
      consentement.
- [ ] Le guide s'ouvre depuis l'espace Intégration, sur téléphone, tablette et ordinateur.
- [ ] Les responsables l'administrent ; les conseillers y retrouvent les supports.
- [ ] Aucun contenu, document ou image du guide n'est accessible par le portail, sans droit ou
      depuis une autre église (tests dédiés) ; un brouillon reste invisible des lecteurs.
- [ ] L'assistant IA administre le guide avec les mêmes droits et confirmations que l'écran.
- [ ] La composition de la maquette est réalisable dans l'éditeur.
- [ ] Aucun nouveau système de suivi individuel.

## Découpage de livraison

Une seule livraison, en cinq étapes : 1) moteur de pages partagé ; 2) variantes de mise en page ;
3) portail et prise de contact ; 4) guide du conseiller ; 5) assistant IA, puis recette.

## Hors périmètre

- Nouveau suivi individuel, fiche consolidée du nouveau, nouveau moteur de relances.
- Rencontres d'intégration comme **objets** ou entités ; Canva intégré dans la page.
- Calendrier ou moteur de récurrence.
- Dépôt de vidéos ; documents autres que PDF ; enregistrement des cases cochées.
- Carte des Familles d'Impact, restauration d'anciennes versions, sous-domaine dédié.
- Tableaux de bord, statistiques et suivi des visiteurs, espace personnel du nouveau.
- Accès de l'assistant IA aux demandes, dossiers et données des nouveaux.

## Décisions déjà prises (2026-11-28)

1. Un **moteur de pages unique**, partagé avec les sites d'événement, plutôt qu'un second éditeur.
2. **Pas de programme ni de rencontres comme objets** : la semaine et les rencontres sont présentées
   en contenu éditorial ; la chaîne WhatsApp porte l'actualité.
3. Familles : le portail **renvoie** vers le formulaire existant et le site des Familles.
4. RGPD : approche ci-dessus, à faire valider par l'église.
5. **Aucun nouveau formulaire** ; le formulaire existant reste la seule entrée nominative, avec un
   choix d'intention activable par église.
6. Le guide du conseiller fait partie de la première livraison (droits ci-dessus, PDF seul, aucune
   coordonnée personnelle, administrable par assistant IA).

## Questions ouvertes

Aucune. Tranché le 2026-11-28 :

1. Les membres de l'équipe d'intégration préparent ; ses responsables, l'Admin et le Secrétariat
   publient.
2. Conservation annoncée (24 mois sans activité), sans purge automatique dans le MVP.
