# Spec — Accueil et suivi des nouveaux arrivants et des nouveaux convertis

- **Numéro** : 100
- **Statut** : Brouillon
- **Créée le** : 2026-12-07
- **Branche suggérée** : `feat/accueil-suivi-deux-pistes`

> ⚠️ Cette spec décrit **QUOI** et **POURQUOI** — jamais **COMMENT**.
> Aucun nom de table, de librairie, d'endpoint ou de composant ici. Le technique va dans `plan.md`.

## Contexte & problème

Deux process d'accueil coexistent dans l'église et se déroulent **au même moment, dans la même
salle**, le dimanche :

- **Process d'intégration** — pour le **nouvel arrivant** (personne qui vient au culte pour la
  première fois). L'équipe d'intégration l'accueille, prend ses coordonnées s'il l'accepte, puis
  le confie à une **famille de disciples** et à son **berger**. À partir de là, **c'est le berger**
  qui recontacte la personne, s'assure qu'elle comprend ce qu'est une famille de disciples et une
  famille d'impact, l'ajoute au groupe WhatsApp et la conduit jusqu'à son intégration complète dans
  la famille. L'équipe d'intégration ne fait pas ce travail : elle **supervise** qu'il est fait.
- **Process MSDP** — pour le **nouveau converti** (personne qui a fait l'appel au salut). L'équipe
  MSDP le reçoit en entretien (en même temps que l'équipe d'intégration), lui explique ce qu'il a
  fait, prend ses coordonnées, puis **un référent MSDP** assure son suivi : recontact s'il le
  souhaite, formation des nouveaux, puis le cursus (PCNC 001 « Bienvenue dans le royaume », 101,
  201, RTT) et l'observation de sa présence régulière à l'église.

**Un nouvel arrivant peut être un nouveau converti ; un nouveau converti n'est pas forcément un
nouvel arrivant** (un habitué de l'église peut faire l'appel au salut). Une personne qui est les
deux suit **les deux process en parallèle**.

Aujourd'hui :

- Une même personne est éclatée entre un **dossier d'accueil** (espace Personnes), un **suivi de
  nouveau converti** (rangé dans l'espace Pastoral, mêlé aux demandes de rendez-vous pastoral) et
  un **parcours** à quatre cases. Les équipes ne s'y retrouvent pas.
- Le lien reçu par un référent MSDP lorsqu'une personne lui est confiée ouvre une page **sans
  coordonnées et sans aucun moyen de rejoindre le dossier** de la personne : il ne peut ni
  l'appeler ni voir où en est son intégration.
- La notion de « nouvel arrivant » n'existe pas explicitement : un nouveau converti déjà connu de
  l'église doit passer par le formulaire public « rejoindre une famille » pour entrer dans le suivi
  MSDP.
- Les comptages anonymes du dimanche (nouveaux arrivants, convertis…) ne se saisissent que dans le
  compte rendu, par une autre personne, après coup.
- Le formulaire public de prise de contact est une longue page verticale : la personne ne sait pas
  où elle en est ni combien il en reste.
- Le parcours ne distingue pas les formations (une seule case « PCNC ») et ne permet pas de noter
  qu'une personne revient régulièrement.
- Aucune vue ne dit, pour l'ensemble des personnes reçues, qui est pris en charge, par qui, et où
  cela bloque.

## Utilisateurs concernés

Les droits viennent des **équipes** (fonctions de département) autant que des rôles :

| Qui | Ce qu'il fait |
|---|---|
| **Conseiller d'intégration** (membre de l'équipe Intégration) | Accueille le dimanche ; saisit le comptage du compte rendu depuis le tableau de bord d'accueil ; partage les liens des formulaires ; affecte famille et berger ; **supervise** la piste Intégration et voit, à titre informatif, si la piste MSDP est prise en charge. |
| **Responsable / adjoint Intégration** | Comme le conseiller, plus les réglages (délais de relance…). |
| **Berger** (et co-berger) d'une famille | Reçoit les personnes confiées à sa famille ; recontacte, fait comprendre famille de disciples / famille d'impact, ajoute au groupe WhatsApp, déclare l'intégration. Voit **seulement** si la personne est suivie par le MSDP et **qui est son référent** — jamais le détail MSDP, sauf si le référent MSDP le lui ouvre. |
| **Conseiller / référent MSDP** (membre de l'équipe MSDP) | Reçoit le nouveau converti ; crée sa fiche (formulaire ou saisie rapide) ; assure son suivi ; coche les formations ; note l'assiduité observée ; **voit la piste Intégration** (repliée par défaut). |
| **Responsable / adjoint MSDP** | Affecte et réaffecte les référents ; supervise la piste MSDP. |
| **Référent soins pastoraux** | Inchangé pour les rendez-vous pastoraux ; garde ses droits actuels sur les suivis de nouveaux convertis. |
| **Pôle formation** (nouvelle équipe, membres d'un département de cette fonction) | Coche les formations suivies (PCNC 001, 101, 201, RTT) sur le parcours des personnes. |
| **Secrétaire** | Peut aussi cocher les formations du parcours (en plus du pôle formation et du MSDP). |
| **Admin / Super Admin** | Accès complet, comme aujourd'hui. |
| **Reporter** | Retrouve dans le compte rendu les comptages saisis par l'intégration. |
| **Ministre, Resp. département, STAR, Faiseur de Disciples** | Aucun accès nouveau (hors appartenance à l'une des équipes ci-dessus, ou rôle de berger). |

## Comportement attendu

### Scénario principal — un dimanche, une personne à la fois nouvel arrivant et nouveau converti

1. Avant le culte, Awa (conseillère d'intégration) ouvre sur son téléphone le **tableau de bord
   d'accueil** de l'intégration. Il montre l'événement du jour et deux zones : **Comptage** et
   **Liens**.
2. Pendant que son binôme présente l'intégration et l'église, Awa saisit au fil de l'eau le
   comptage, avec **exactement les rubriques de la section Intégration du compte rendu** (nouveaux
   arrivants hommes, nouveaux arrivants femmes, de passage, nouveaux convertis, renouvellement de
   vœux). Chaque saisie est enregistrée immédiatement et **apparaît dans le compte rendu** du culte
   du jour.
3. Depuis la zone **Liens**, Awa affiche le QR code du formulaire « nouvel arrivant » ; une autre
   personne, qui a fait l'appel au salut, est orientée vers l'équipe MSDP présente dans la salle.
4. Paul remplit le formulaire sur son téléphone. Le formulaire avance **par étapes horizontales**
   (Identité → Recontact → Coordonnées → Situation → Récapitulatif), avec un **fil
   d'avancement** qui indique l'étape et la suivante. Le **Récapitulatif** présente toutes ses
   réponses, regroupées ; il peut revenir sur une étape pour corriger, puis accepte en une ligne
   l'utilisation de ses informations (le détail s'ouvre par « En savoir plus ») et envoie.
5. Paul a coché qu'il vient pour la première fois **et** qu'il a fait l'appel au salut. Une seule
   **fiche personne** est créée, avec **deux pistes** ouvertes : **Intégration** et **MSDP**.
6. Awa affecte une famille ; le berger de la famille est prévenu. La piste Intégration passe
   « Confiée au berger ». Désormais, c'est le berger qui la fait avancer : recontacté → famille de
   disciples et famille d'impact comprises → ajouté au groupe WhatsApp → **intégré** (fin de la
   piste).
7. Le responsable MSDP confie Paul à Marc (référent MSDP). Marc reçoit une notification ; le lien
   ouvre **la fiche de Paul, sur la piste MSDP** : il y trouve ses coordonnées, l'historique et,
   **repliée**, l'état de la piste Intégration (famille, berger).
8. Marc note le recontact, puis la formation des nouveaux ; au fil des mois il coche PCNC 001
   « Bienvenue dans le royaume », 101, 201, RTT et indique, par une simple observation, que Paul
   **vient régulièrement**. Quand Paul a suivi ses formations et est intégré dans l'église, Marc
   **termine** la piste MSDP.
9. Sur la fiche, le berger de Paul voit seulement « Suivi par le MSDP — référent : Marc », pour
   pouvoir se rapprocher de lui.
10. L'équipe d'intégration, dans sa **vue de supervision**, voit Paul : piste Intégration
    (étape, berger, retard éventuel) en détail ; piste MSDP en **information seule** (« prise en
    charge » / « en attente de référent »), sans détail.

### Scénarios alternatifs / cas limites

- **Nouvel arrivant qui ne veut pas laisser ses coordonnées** : il ne remplit pas le formulaire
  (remplir, c'est accepter d'être recontacté) ; il est seulement compté dans le tableau de bord
  d'accueil, donc dans le compte rendu.
- **Enregistrement au fil des étapes** : chaque étape franchie est enregistrée, à l'état **« non
  envoyé »**. Une ligne discrète l'annonce dès la première étape (« Tes réponses sont enregistrées
  au fur et à mesure ; si tu n'envoies pas, elles seront effacées »). Le consentement reste au
  récapitulatif : l'envoi fait passer la demande à l'état « envoyé » et ouvre les pistes.
- **Formulaire non envoyé** : il reste à l'état « non envoyé », sans ouvrir de piste. C'est une
  **information seule** : l'équipe le voit **anonymisé** dans « Formulaires du jour » (« Non envoyé ·
  arrêt à l'étape N », sans nom ni téléphone) et ne recontacte pas la personne. La réponse « appel
  au salut » (donnée religieuse) n'est conservée **qu'à l'envoi**. Un **nettoyage** efface les
  formulaires non envoyés **après 7 jours**, en ne gardant que le compte anonyme des étapes d'arrêt
  pour les statistiques.
- **Formulaire rempli en dehors d'un culte** (lien partagé, QR d'une affiche, portail d'accueil) :
  il est rattaché à l'événement du jour qui attend un compte rendu **seulement s'il est envoyé ce
  jour-là** ; sinon il n'est rattaché à aucun événement et apparaît dans la file « Nouveaux
  arrivants » avec la mention « hors culte ». Le compte rendu n'en est pas affecté (le comptage est
  manuel) ; l'équipe peut rattacher à la main une demande à un événement si besoin.
- **Nouveau converti déjà connu de l'église** : depuis un **lien rapide** (tableau de bord
  d'accueil ou file MSDP), l'équipe MSDP ouvre une saisie interne avec les informations classiques
  (prénom, nom, téléphone, quartier, tranche d'âge) ; seule la piste MSDP est
  ouverte. **Avant de créer**, la saisie cherche une fiche existante (nom, téléphone, email) et
  propose de **rattacher** la piste MSDP à la fiche trouvée en un geste ; une nouvelle fiche n'est
  créée que si aucune ne correspond ou si l'équipe le confirme.
- **Nouvel arrivant non converti** : seule la piste Intégration est ouverte ; la fiche ne montre
  aucune zone MSDP vide.
- **Le référent MSDP ouvre la fiche** : il voit la piste Intégration, **repliée** par défaut, pour
  ne pas être submergé ; il peut la déplier.
- **Le référent MSDP « donne la main » au berger** : le berger voit alors la piste MSDP de cette
  personne (lecture seule). Le référent peut retirer cet accès.
  Il ne voit alors que les **étapes et les formations**, jamais les notes ni l'historique MSDP.
- **Relances** : chaque équipe est relancée **par ses propres notifications** sur son propre
  périmètre (berger et intégration pour la piste Intégration ; référent et responsables MSDP pour la
  piste MSDP). L'équipe d'intégration **ne relance pas** l'équipe MSDP.
- **Saisie du comptage à deux téléphones** : deux conseillers saisissent en même temps ; aucune
  saisie n'efface l'autre.
- **Compte rendu déjà rempli à la main** : la valeur saisie dans le tableau de bord d'accueil et
  celle du compte rendu sont **la même donnée** ; la dernière modification fait foi, des deux côtés.
- **Quel événement ?** Le comptage suit les comptes rendus : le tableau de bord retient les
  événements **du jour** (heure de Paris) de l'église pour lesquels un compte rendu est attendu.
  Un seul : il est choisi d'office. Plusieurs (deux cultes) : le conseiller choisit, et l'appareil
  s'en souvient pour la journée. Aucun : le tableau de bord le dit et ne permet pas de compter.
  Une correction après coup se fait dans le compte rendu lui-même (même donnée).
- **Fiches existantes** : les dossiers d'accueil, suivis de nouveaux convertis et parcours actuels
  sont repris dans les fiches, sans perte d'historique ; l'ancienne case « PCNC » n'a été cochée
  par personne en production : elle n'est pas reprise.
- **Ancien lien** : un lien déjà reçu par email (ancienne page de suivi, ancien dossier) mène à la
  bonne fiche.
- **Retour en arrière dans le formulaire** : les réponses déjà données ne sont pas perdues.
- **Fiche sur téléphone** : les bergers et référents la consultent surtout sur téléphone. En haut,
  « Appeler » et « WhatsApp » en un geste ; les pistes et le parcours deviennent des onglets, celui
  de la personne qui regarde s'ouvrant en premier (MSDP pour le référent, Intégration pour le
  berger et l'équipe d'accueil) ; la prochaine étape de sa piste est un bouton à portée de pouce.
  Les droits de lecture restent ceux décrits plus haut.

### Navigation

Le bloc **« Intégration »** de l'espace **Personnes** garde son nom et accueille les nouvelles
entrées. Chacun n'y voit que ce que ses droits lui ouvrent :

| Entrée | Remplace | Qui la voit |
|---|---|---|
| **Accueil du dimanche** | (nouveau) | équipes Intégration et MSDP |
| **Nouveaux arrivants** | « Dossiers d'intégration » | équipe Intégration (tous) ; berger (« Mes nouveaux arrivants » : ses personnes) |
| **Nouveaux convertis** | la partie « nouveaux convertis » de Pastoral › Suivi pastoral | équipe MSDP (tous) ; référent hors équipe (ses suivis) ; Référent soins pastoraux |
| **Supervision** | (nouveau) | responsables Intégration et MSDP, Admin, Secrétaire |
| **Parcours** | « Parcours d'intégration » | équipes Intégration et MSDP, pôle formation, Secrétaire |
| **Bergers de famille**, **Statistiques**, **Guide du conseiller**, **Portail des nouveaux** (ex-« Portail d'accueil », libellés seulement : l'adresse publique ne change pas), **Paramètres** | inchangés (Statistiques regroupe intégration, MSDP et arrêts du formulaire) | inchangé |

- Dans l'espace **Pastoral**, « Suivi pastoral » devient **« Soins pastoraux »** et ne contient
  plus que les demandes de rendez-vous de soins pastoraux ; ses statistiques et réglages restent
  les siens.
- Disparaissent comme entrées : « Dossiers d'intégration » et la partie nouveaux convertis du suivi
  pastoral ; leurs anciennes adresses mènent aux nouvelles (fiche de la personne).
- Sur téléphone, l'Accueil propose un raccourci vers la page de l'équipe : « Accueil du dimanche »
  pour l'intégration, « Mes nouveaux arrivants » pour un berger, « Nouveaux convertis » pour le MSDP.

## Critères d'acceptation

**Fiche personne**
- [ ] Une personne reçue a **une seule fiche**, accessible à une seule adresse, qui montre les
      pistes ouvertes pour elle (Intégration, MSDP, ou les deux) et son parcours.
- [ ] Le lien de la notification d'affectation MSDP ouvre la fiche sur la piste MSDP, avec les
      coordonnées de la personne.
- [ ] Depuis n'importe quelle page de suivi, on rejoint la fiche de la personne en un clic.
- [ ] Le référent MSDP voit la piste Intégration, repliée par défaut.
- [ ] Le berger voit si la personne est suivie par le MSDP et le nom de son référent, et rien
      d'autre de la piste MSDP tant que le référent ne lui a pas ouvert l'accès.
- [ ] L'équipe d'intégration voit l'état de la piste MSDP (prise en charge ou non) sans aucun détail
      (ni notes, ni formations, ni historique MSDP).
- [ ] Une personne sans droit sur une fiche reçoit « introuvable », sans révéler son existence.

**Pistes**
- [ ] La piste Intégration suit : reçue → confiée au berger → recontactée → familles comprises →
      groupe WhatsApp → intégrée (fin), les étapes après « confiée » étant faites par le berger.
- [ ] La piste MSDP suit : reçue → référent affecté → recontactée (si souhaité) → formation des
      nouveaux → terminée (fin), plus l'abandon motivé.
- [ ] Les deux pistes d'une même personne avancent indépendamment l'une de l'autre.
- [ ] Chaque équipe n'est relancée que pour sa propre piste.

**Tableau de bord d'accueil**
- [ ] Un conseiller d'intégration saisit sur téléphone, pour l'événement du jour, les rubriques de
      la section Intégration du compte rendu (nouveaux arrivants hommes, nouveaux arrivants femmes,
      de passage, nouveaux convertis, renouvellement de vœux), **en tapant la valeur** ou par + et −,
      et la valeur apparaît dans le compte rendu.
- [ ] La liste « Formulaires du jour » se met à jour d'elle-même ; elle ne contient que les
      personnes qui ont accepté de remplir le formulaire (envoyé ou non envoyé), et l'indique.
- [ ] Le comptage reste **manuel** et fait référence pour le compte rendu ; il n'est jamais déduit des
      formulaires. Le tableau de bord met les deux côte à côte (personnes comptées / formulaires
      remplis) comme contrôle de cohérence.
- [ ] Une valeur modifiée dans le compte rendu apparaît dans le tableau de bord, et inversement.
- [ ] Le tableau de bord donne en un geste le lien et le QR code du formulaire nouvel arrivant et
      l'accès à la saisie rapide MSDP.
- [ ] Le comptage n'exige aucune donnée nominative.

**Formulaire de prise de contact**
- [ ] Le formulaire public se présente en étapes successives avec un fil d'avancement visible
      (étape courante / nombre d'étapes).
- [ ] Les étapes sont, dans l'ordre : **Identité** (prénom, nom, tranche d'âge) →
      **Recontact** (« cette semaine » ou « plus tard », pas de refus) → **Coordonnées**
      (téléphone ; quartier ou commune, présenté comme le moyen qu'une personne de l'église proche
      prenne de ses nouvelles ; **pas d'email**) → **Situation** (première venue, appel au salut,
      souhait) → **Récapitulatif** (avec le consentement).
- [ ] Le souhait se choisit parmi des formulations sans jargon : découvrir l'église, être
      accompagné·e, rencontrer des membres de l'église près de chez moi, ou « autre chose » avec un
      texte libre.
- [ ] L'information sur les données tient en **une ligne** (finalité, responsable, durée) avec la
      case de consentement, au récapitulatif ; le texte complet s'ouvre sur demande (« En savoir
      plus ») sans quitter le formulaire.
- [ ] Chaque étape franchie est enregistrée à l'état « non envoyé », annoncé dès la première étape ;
      l'envoi (avec le consentement) le fait passer à « envoyé ».
- [ ] La réponse « appel au salut » n'est jamais conservée dans un formulaire non envoyé.
- [ ] Un formulaire non envoyé n'apparaît à l'équipe que de façon anonyme (étape d'arrêt), et
      l'équipe ne peut pas recontacter la personne à partir de lui.
- [ ] Un formulaire envoyé un jour sans événement attendant un compte rendu n'est rattaché à aucun
      événement et porte la mention « hors culte ».
- [ ] Les formulaires non envoyés sont effacés après 7 jours ; seul le nombre de
      formulaires arrêtés à chaque étape, sans donnée personnelle, reste dans les statistiques.
- [ ] Une étape Récapitulatif montre toutes les réponses regroupées avant l'envoi, et permet de
      revenir corriger une étape.
- [ ] Le formulaire demande séparément « première venue » et « appel au salut » ; les réponses
      ouvrent la ou les pistes correspondantes.
- [ ] Le formulaire est utilisable au téléphone et au clavier.

**Saisie rapide MSDP**
- [ ] Un membre de l'équipe MSDP ouvre, depuis un lien rapide, une saisie interne (prénom, nom,
      téléphone, quartier, tranche d'âge) ; seule la piste MSDP est ouverte.
- [ ] La saisie propose les fiches existantes qui correspondent et permet d'y rattacher la piste
      MSDP en un geste ; aucun doublon n'est créé sans confirmation.

**Parcours**
- [ ] Le pôle formation, la Secrétaire et l'équipe MSDP peuvent cocher les formations.
- [ ] Le parcours distingue PCNC 001 « Bienvenue dans le royaume », 101, 201 et RTT, dans cet ordre,
      chacun daté quand il est coché.
- [ ] Une case « Assidu » (vient régulièrement, on le voit au culte ou aux activités de l'église),
      à côté des formations, est cochée ou décochée par le référent MSDP ou les rôles qui cochent
      les formations ; aucun pointage n'est demandé.
- [ ] Sur téléphone, la fiche montre « Appeler » et « WhatsApp » en tête, ses pistes en onglets
      (celle du lecteur d'abord) et la prochaine étape en bouton fixe.

**Supervision et navigation**
- [ ] La vue de supervision de l'intégration liste les personnes avec : piste Intégration en détail
      (étape, berger, retard) et piste MSDP en information seule ; filtres « en retard » et « sans
      berger ».
- [ ] La file MSDP n'est plus dans l'espace Pastoral ; les rendez-vous pastoraux y restent.
- [ ] Les anciennes adresses mènent aux nouvelles.
- [ ] Les données existantes sont reprises sans perte.

## Hors périmètre

- Le **suivi des bergers après l'intégration** dans la famille (vie de la famille d'impact,
  discipolat) : chantier ultérieur.
- La définition fine de la **fin de la piste MSDP** au-delà de « formations suivies et intégrée
  dans l'église » (à recadrer avec le MSDP).
- Un pointage de présence aux cultes : l'assiduité reste une observation.
- La refonte générale de la navigation de Koinonia (issue #851) : seul l'espace « Accueil &
  suivi » est revu ici.
- Les demandes de rendez-vous pastoral : leur fonctionnement ne change pas (seul leur voisinage dans
  le menu change).
- La relance de l'équipe MSDP par l'équipe d'intégration (volontairement exclue).
- La « vue personnalisée » par utilisateur (choisir soi-même les blocs affichés) : seule la piste
  Intégration repliée pour le référent MSDP est prévue.

## Questions ouvertes

- Sans email, la personne ne reçoit plus d'accusé par email ni « retrouver ma demande » : à confirmer
  au plan (le téléphone reste le seul canal).

- Nom de la nouvelle équipe (fonction de département) « Pôle formation » à confirmer.
- Fin de la piste MSDP à recadrer avec l'équipe MSDP (hors périmètre pour l'instant : « terminée »
  reste une décision du référent).
- Découpage de livraison envisagé (à confirmer au plan) : **lot 0** — correctif immédiat de la page
  de suivi MSDP (coordonnées et lien vers le dossier) ; lot 1 — fiche personne et navigation ;
  lot 2 — tableau de bord d'accueil et compte rendu ; lot 3 — formulaire par étapes et saisie
  rapide MSDP ; lot 4 — parcours détaillé, pôle formation et supervision.
