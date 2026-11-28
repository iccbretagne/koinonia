# Spec — Raccourcis de l'Accueil adaptés au rôle

- **Numéro** : 093
- **Statut** : Brouillon
- **Créée le** : 2026-11-28
- **Branche suggérée** : `feat/raccourcis-accueil`

> ⚠️ Cette spec décrit **QUOI** et **POURQUOI**, jamais **COMMENT**.
> Aucun nom de table, de librairie, d'endpoint ou de composant ici. Le technique va dans `plan.md`.

## Contexte & problème

La spec 092 a rangé l'application par métier. Les espaces, la barre du bas et le bloc « À traiter »
s'adaptent tous au rôle. Les **raccourcis de l'Accueil**, eux, n'ont pas changé : c'est toujours la
même liste figée de six entrées, quel que soit le rôle (Mon planning, Planning, Calendrier de
l'église, Mes demandes, Audio, Mon profil). La recette de la v1.47.0 sur mobile l'a montré.

Conséquences :
- **Le travail propre au rôle est absent.** Un Comptable, une Référente soins pastoraux, un
  Reporter, un Faiseur de disciples ou un membre de l'équipe Navette ne trouvent aucun raccourci
  vers leur travail : demandes comptables, trésorerie, suivi pastoral, comptes rendus, discipolat,
  navette.
- **Les raccourcis doublent la barre du bas.** Sur mobile, un Admin voit « Planning » à la fois
  dans ses raccourcis et dans la barre juste en dessous.
- **Certaines entrées sont peu utiles.** « Mon profil » est déjà dans le menu du compte. « Audio »
  est proposé à tous alors que peu de rôles l'utilisent chaque semaine.
- **Les gestes fréquents sont absents.** La recherche propose depuis la spec 092 des actions
  fréquentes, comme déclarer une absence, nouvelle demande, nouvel événement ou nouvelle demande
  comptable. L'Accueil ne les propose pas, alors que c'est la première page qu'on voit.

Le but est que les raccourcis répondent à la question « qu'est-ce que je fais le plus souvent
ici ? » pour la personne connectée, sans répéter ce que la barre du bas et le bloc « À traiter »
montrent déjà.

## Utilisateurs concernés

Tous les rôles d'église, avec en particulier :
- **Admin / Super Admin** : gestion des événements, accès, STAR ;
- **Secrétaire** : traitement des demandes, événements, comptes rendus, questionnaires ;
- **Comptable** : demandes comptables, trésorerie, navette, page de dons ;
- **Référent soins pastoraux** : suivi pastoral, demandes de rendez-vous ;
- **Ministre / Resp. département** : planning des départements, disponibilités, demandes ;
- **Reporter** : comptes rendus ;
- **Faiseur de disciples** : discipolat ;
- **STAR** : mon planning, déclarer une absence, mes demandes, mes inscriptions ;
- **équipes définies par une fonction de département**, quel que soit le rôle : Navette, Vie des
  STAR (candidatures), Captation audio, Photos et Production média, Intégration ;
- **pasteur en vue pastorale** : l'Accueil montre déjà le tableau pastoral, cette spec ne le
  change pas.

Aucun rôle ne gagne ni ne perd de droit. Un raccourci n'apparaît que si la personne peut déjà
ouvrir l'écran ou faire l'action qu'il désigne.

## Comportement attendu

### Principes

1. **Le travail du rôle d'abord.** Les raccourcis viennent du rôle principal de la personne, avec
   le même ordre de priorité que la barre du bas de la spec 092. Viennent ensuite ses autres
   rôles, puis ses équipes.
2. **Des actions autant que des écrans.** Un raccourci peut ouvrir un écran (« Trésorerie ») ou
   lancer un geste fréquent (« Déclarer une absence », « Nouvelle demande comptable »). Une action
   a le même libellé et mène au même endroit que dans la recherche.
3. **Pas de doublon.**
   - Pas de raccourci vers un écran déjà présent dans la barre du bas du rôle principal.
   - Pas de raccourci vers l'écran d'une file déjà affichée dans le bloc « À traiter » de la
     personne.
   - Jamais deux raccourcis vers le même écran.
4. **Peu de raccourcis.** Au plus **six**. S'il y a plus de candidats, on garde les premiers dans
   l'ordre du rôle.
5. **Pas de raccourci inutile.** « Mon profil » n'est plus un raccourci, puisqu'il est dans le menu
   du compte. Un module désactivé, un écran refusé ou une équipe dont la personne ne fait pas
   partie ne produisent aucun raccourci.
6. **Mêmes libellés que la navigation.** Chaque raccourci porte le libellé de l'écran dans la
   navigation (spec 092), avec une courte description de ce qu'on y fait.

### Raccourcis visés par rôle principal

Chaque ligne donne l'ordre de priorité des candidats. Ceux qui sont déjà dans la barre du bas du
rôle (spec 092) sont retirés.

| Rôle principal | Candidats, par priorité |
|---|---|
| Admin, Super Admin | Nouvel événement · Gérer les événements · Accès & rôles · Comptes rendus · Traitement des demandes · Mes demandes |
| Secrétaire | Nouvel événement · Comptes rendus · Questionnaires · Gérer les événements · Mes demandes · Calendrier de l'église |
| Comptable | Nouvelle saisie de trésorerie · Statistiques (Finances) · Page de dons · Mes demandes |
| Référent soins pastoraux | Agenda des pasteurs · Demander un rendez-vous · Calendrier de l'église · Mon planning |
| Ministre, Resp. département | Déclarer une absence · Disponibilités · Nouvelle demande · Nouvelle demande comptable · Mes demandes · STAR |
| Reporter | Gérer les événements (lecture) · Mes demandes |
| Faiseur de disciples | Calendrier de l'église · Demander un rendez-vous · Mon planning |
| STAR | Déclarer une absence · Mes inscriptions · Audio · Demander un rendez-vous |

Viennent ensuite, dans cet ordre et tant qu'il reste de la place :
- les raccourcis des **autres rôles** de la personne, par ordre de priorité de ces rôles ;
- les raccourcis de ses **équipes** :
  - **Navette** : Navette ;
  - **Vie des STAR** : Candidatures ;
  - **Captation audio** : Audio (Production) ;
  - **Photos ou Production média** : Communication & Production ;
  - **Intégration** : Dossiers d'intégration ;
  - **rôle d'événement de billetterie** : Billetterie ;
  - **gestionnaire de questionnaires** : Questionnaires.

[À CLARIFIER : le contenu de chaque ligne est un choix par défaut à valider avec les
responsables de chaque métier, en particulier Comptable, Référent soins pastoraux et Reporter.]

### Scénario principal — Comptable sur mobile

1. Une Comptable ouvre l'application sur son téléphone et arrive sur l'Accueil.
2. Sa barre du bas affiche Accueil · Demandes comptables · Trésorerie · Navette · Plus.
3. Son bloc « À traiter » affiche « 3 demandes à valider » et « 2 justificatifs à examiner ».
4. Ses raccourcis proposent « Nouvelle saisie de trésorerie », « Statistiques », « Page de dons »
   et « Mes demandes ». Il n'y a ni « Planning », ni « Audio », ni « Mon profil ». Aucun ne
   répète la barre du bas ni le bloc « À traiter ».
5. Elle touche « Nouvelle saisie de trésorerie » et arrive directement sur le formulaire de
   saisie.

### Scénarios alternatifs / cas limites

- **STAR sans fiche liée** : « Déclarer une absence » et « Mon planning » n'apparaissent pas. Il
  reste « Mes inscriptions », « Audio » et « Demander un rendez-vous » s'ils sont ouverts.
- **STAR de l'équipe Navette** : ses raccourcis de STAR, puis « Navette ».
- **Cumul Ministre et Faiseur de disciples** : le rôle principal est Ministre. Ses raccourcis
  passent d'abord, puis ceux du Faiseur de disciples, comme « Discipolat » ou « Demander un
  rendez-vous », tant qu'il reste de la place et sans doublon.
- **Admin qui est aussi Comptable** : le rôle principal est Admin. « Nouvelle saisie de
  trésorerie » peut suivre s'il reste de la place.
- **Module désactivé** (trésorerie, navette, billetterie, questionnaires, audio…) : ses
  raccourcis disparaissent, et le suivant de la liste prend la place.
- **Moins de deux raccourcis possibles** : la section s'affiche avec ce qu'il y a. Sans aucun
  raccourci, la section « Raccourcis » n'apparaît pas.
- **Vue pastorale** : l'Accueil garde le tableau pastoral actuel, sans changement.
- **Changement d'église** : les raccourcis sont recalculés selon les rôles, équipes et modules de
  l'église courante.
- **Ordinateur et mobile** : la même liste s'affiche sur les deux. Sur ordinateur, on garde la règle
  « pas de doublon avec la barre du bas » pour avoir une seule liste par personne.
  [À CLARIFIER : choix par défaut à valider. L'autre possibilité est de remettre ces destinations
  sur ordinateur, où la barre du bas n'existe pas.]
- **Bloc « À traiter » vide** (rien en attente) : l'écran de cette file peut redevenir un
  raccourci, si la personne y a accès et qu'il n'est pas dans sa barre du bas.
  [À CLARIFIER : choix par défaut à valider. Sinon, la file reste exclue des raccourcis en
  permanence.]

## Critères d'acceptation

- [ ] Pour chacun des neuf rôles principaux, les raccourcis affichés suivent le tableau, moins les
      destinations de la barre du bas et les files du bloc « À traiter » de la personne.
- [ ] Il n'y a jamais plus de six raccourcis.
- [ ] Aucun raccourci ne mène au même écran qu'un autre raccourci, qu'un bouton de la barre du bas
      du rôle principal ou qu'une file affichée dans le bloc « À traiter ».
- [ ] « Mon profil » n'est plus un raccourci.
- [ ] Chaque raccourci ouvre un écran que la personne peut ouvrir, ou lance une action qu'elle peut
      faire. Un test par rôle vérifie qu'aucun raccourci ne mène à « Accès refusé ».
- [ ] Un module désactivé ne produit aucun raccourci, et le suivant de la liste prend la place.
- [ ] Les raccourcis d'équipe (Navette, Candidatures, Audio Production, Communication &
      Production, Dossiers d'intégration, Billetterie, Questionnaires) n'apparaissent qu'aux
      membres de l'équipe ou aux titulaires du rôle d'événement concerné.
- [ ] Un raccourci-action porte le même libellé et mène au même endroit que l'action de la
      recherche.
- [ ] Chaque raccourci porte le même libellé que l'écran dans la navigation.
- [ ] Sur mobile, les raccourcis restent lisibles et cliquables, sans défilement horizontal, avec
      des zones tactiles d'au moins 44 px.
- [ ] L'Accueil de la vue pastorale ne change pas.
- [ ] Le temps d'affichage de l'Accueil ne se dégrade pas de façon perceptible : les raccourcis
      viennent des droits déjà connus de la page, sans recherche supplémentaire par raccourci.

## Hors périmètre

- La personnalisation des raccourcis par la personne : épingler, réordonner ou masquer.
- Toute modification de la barre du bas, du bloc « À traiter », des espaces ou de la recherche
  (spec 092).
- Les raccourcis de l'application installée (menu de l'icône sur le téléphone).
- Des compteurs sur les raccourcis. Les compteurs restent dans le bloc « À traiter ».
- Le tableau pastoral de la vue pastorale.
- Tout nouvel écran ou toute nouvelle action : on ne relie que ce qui existe déjà.

## Questions ouvertes

1. [À CLARIFIER : le contenu du tableau par rôle est un choix par défaut à valider, en
   particulier pour le Comptable, le Référent soins pastoraux et le Reporter.]
2. [À CLARIFIER : sur ordinateur, faut-il aussi exclure les destinations de la barre du bas ? Le
   choix par défaut est oui, avec une seule liste pour tous les écrans.]
3. [À CLARIFIER : une file du bloc « À traiter » sans élément en attente peut-elle redevenir un
   raccourci ? Le choix par défaut est oui.]
4. [À CLARIFIER : faut-il retirer « Mon profil » des raccourcis ? Le choix par défaut est oui,
   puisqu'il est dans le menu du compte.]
5. [À CLARIFIER : est-ce que six raccourcis au plus est la bonne limite ? Le choix par défaut est
   six, soit trois lignes de deux sur tablette.]
