# Spec — Formulaire de candidature au service paramétrable par église

- **Numéro** : 103
- **Statut** : Implémentée
- **Créée le** : 2026-12-10
- **Branche suggérée** : `feat/candidatures-formulaire-parametrable`

> ⚠️ Cette spec décrit **QUOI** et **POURQUOI** — jamais **COMMENT**.
> Aucun nom de table, de librairie, d'endpoint ou de composant ici. Le technique va dans `plan.md`.

## Contexte & problème

Une personne qui veut servir remplit en ligne sa fiche de candidature (spec 077). Le Pôle Vie des
STAR (PVS) la reçoit, la télécharge en PDF, l'oriente vers des départements, organise l'entretien.

Ce formulaire est **le même pour toutes les églises**, et son contenu ne se règle nulle part :

- une église qui veut poser une question de plus (« Comment as-tu connu l'église ? »), en retirer
  une (« Nombre d'enfants »), en rendre une obligatoire ou en reformuler une ne le peut pas ;
- la liste des formations proposées est celle des églises ICC (PCNC 001, 101, 201, RTT, ACB,
  IEBI), avec la mention « églises ICC » : une église qui n'est pas d'ICC, ou qui a d'autres
  formations, présente à ses candidats des formations qui ne la concernent pas ;
- toute évolution demandée par une église passe par une modification de l'application, qui
  s'impose ensuite à toutes les autres.

Koinonia dispose déjà d'un outil de formulaires (spec 079) que les églises construisent
elles-mêmes. La candidature au service doit devenir **un formulaire de cet outil**, propre à chaque
église, sans rien perdre de ce qui fait sa valeur aujourd'hui : la photo, la fiche lisible par le
PVS, le PDF imprimable, la création de la fiche STAR à l'accueil, l'entretien.

Deux exigences encadrent cette bascule :

1. **Une fiche reçue ne change plus.** Si l'église modifie son formulaire, une candidature reçue
   avant s'affiche et s'imprime exactement comme elle a été remplie (mêmes questions, mêmes
   libellés, mêmes réponses).
2. **Rien ne change pour une église qui ne touche à rien.** Le formulaire, la fiche et le PDF
   d'une église qui ne modifie pas son formulaire restent ceux d'aujourd'hui, candidatures déjà
   reçues comprises.

## Utilisateurs concernés

- **Candidat** (sans compte) : remplit le formulaire public de son église ; ne voit aucune
  différence tant que l'église n'a rien modifié.
- **Équipe Vie des STAR (PVS)** : reçoit, lit et télécharge les fiches comme aujourd'hui. Ses
  **responsables et adjoints** construisent et mettent en ligne le formulaire de leur église ; les
  autres membres du PVS le consultent seulement.
- **Admin** : construit le formulaire de son église et administre les candidatures (comme
  aujourd'hui avec le droit d'administration des candidatures).
- **Super Admin** : mêmes droits que l'Admin, dans chaque église.
- **Ministre et Resp. département** des départements affectés : lisent la fiche et le PDF
  aux mêmes conditions qu'aujourd'hui (après affectation).
- **STAR accueilli** : relit sa propre fiche dans « Mon profil », telle qu'il l'a remplie.
- **Secrétaire** : toujours exclu des candidatures, comme aujourd'hui. Les candidatures
  n'apparaissent pas non plus dans la liste des formulaires de l'église, que le Secrétariat gère.
- Faiseur de Disciples, Reporter, Comptable, Référent soins pastoraux : non concernés.

## Comportement attendu

### Scénario principal — une église adapte son formulaire

1. Une responsable du PVS ouvre « Candidatures » › formulaire de candidature. Elle y trouve le
   formulaire actuel de son église, identique à celui en ligne aujourd'hui, rangé en sections
   (« Qui es-tu ? », « Adresse et contact », « Parcours spirituel », « Service », « Pour mieux te
   connaître », « Qui verra ta fiche ? »).
2. Elle remplace la liste des formations par celles de son église, retire « Nombre d'enfants »,
   rend « Téléphone » obligatoire et ajoute, dans « Service », une question à choix « Sur quel
   créneau es-tu disponible ? » (samedi, dimanche matin, dimanche après-midi).
3. Les questions indispensables — prénom, nom, date de naissance, téléphone, email, photo — sont
   signalées comme requises par le fonctionnement des candidatures : elle peut reformuler leur
   libellé et les déplacer, mais pas les supprimer. Prénom, nom, date de naissance et photo
   restent obligatoires ; téléphone et email suivent la règle « au moins l'un des deux » (voir
   cas limites), et l'église peut rendre l'un ou l'autre obligatoire.
4. Pour chaque question, une case « Afficher dans le PDF » (cochée par défaut) décide si la
   réponse figure sur le PDF.
5. Ses modifications restent en **brouillon** : le formulaire public ne change pas. Elle
   prévisualise le brouillon tel que le candidat le verra, puis clique « Mettre en ligne ».
6. Le candidat suivant remplit la nouvelle version, sur téléphone comme sur ordinateur.
7. Le PVS reçoit sa fiche : les réponses apparaissent dans l'ordre et sous les titres du
   formulaire, la nouvelle question comprise. Le PDF suit la même structure : en-tête de
   l'église, encart d'identité avec la photo, puis une rubrique par section.
8. Une candidature reçue la semaine précédente s'affiche et s'imprime toujours avec l'ancienne
   liste de formations et la question « Nombre d'enfants ».

### Scénario — une église qui ne change rien

1. Après la mise en service, une église n'ouvre jamais l'écran du formulaire.
2. Son formulaire public, ses fiches et ses PDF — y compris ceux des candidatures reçues avant
   la mise en service — restent les mêmes qu'avant : mêmes questions, mêmes sections, même ordre,
   même contenu, même présentation.

### Scénario — accueil et entretien

1. Le PVS affecte la candidature à un département ; le responsable accueille la personne.
2. La fiche STAR est créée ou rattachée à partir des réponses d'identité (prénom, nom, date de
   naissance, téléphone, email, photo), quel que soit le libellé que l'église leur a donné.
3. L'entretien (créneaux, lien personnel, rappels) fonctionne comme aujourd'hui, avec le même
   email et le même téléphone.

### Scénarios alternatifs / cas limites

- **Si l'église modifie une question qui a déjà des réponses** (libellé, choix retiré,
  suppression), les candidatures déjà reçues gardent la question et la réponse telles qu'elles
  étaient à l'envoi ; seules les suivantes voient la nouvelle version.
- **Si l'église enregistre des modifications sans les mettre en ligne**, le formulaire public
  reste la version en ligne précédente ; l'écran signale qu'un brouillon attend, et permet de
  l'abandonner pour revenir à la version en ligne.
- **Si un candidat a commencé le formulaire au moment où l'église met une nouvelle version en
  ligne**, il n'est pas bloqué : son envoi est accepté s'il répond à ce qu'il a vu ; à défaut,
  il voit les questions nouvelles et ses réponses restées valables sont conservées.
- **Quand une question est masquée par une condition** (ex. « Date de baptême » seulement si
  « Es-tu baptisé(e) ? » = Oui), elle n'apparaît ni sur la fiche ni sur le PDF si elle n'a pas été
  posée.
- **Quand une question n'a pas de réponse** (facultative laissée vide), la fiche et le PDF
  l'affichent exactement comme aujourd'hui pour les champs vides.
- **Si le candidat ne donne ni téléphone ni email**, l'envoi est refusé avec un message clair :
  sans moyen de le joindre, ni le PVS ni l'entretien ne peuvent fonctionner. C'est le seul
  changement visible pour une église qui ne modifie rien ; il ne touche pas les candidatures déjà
  reçues.
- **Quand une question est décochée « Afficher dans le PDF »**, elle reste visible sur la fiche
  dans l'application, mais absente du PDF.
- **Si une église n'a pas de département de fonction Vie des STAR**, le formulaire public reste
  indisponible, comme aujourd'hui ; l'Admin peut néanmoins préparer le formulaire.
- **Quand une candidature est effacée** (non retenue ou jamais traitée, au terme de la durée de
  conservation réglée dans les candidatures), toutes ses réponses, sa photo et sa fiche figée
  sont effacées avec elle, comme aujourd'hui. Les règles de conservation des autres formulaires
  ne s'appliquent pas aux candidatures.
- **Le formulaire de candidature n'apparaît pas** dans la liste des formulaires de l'église et
  ne peut être ni dupliqué ni supprimé : chaque église en a exactement un.
- **Les questions reprises de l'ancien formulaire** gardent leurs aides et leurs contrôles
  actuels (ex. date de naissance dans le passé, email valide, photo d'identité de taille
  limitée).
- **Une église qui n'est pas d'ICC** peut retirer entièrement la question des formations, ou
  la mention « églises ICC ».

## Critères d'acceptation

- [ ] Chaque église dispose, dès la mise en service, d'un formulaire de candidature identique à
      l'actuel (questions, libellés, aides, sections, ordre, caractère obligatoire, conditions
      d'affichage).
- [ ] Un candidat d'une église qui n'a rien modifié ne voit aucune différence sur le formulaire
      public, sur téléphone comme sur ordinateur.
- [ ] Le PDF d'une candidature reçue avant la mise en service a le même contenu que celui produit
      avant, et une présentation équivalente (en-tête, encart d'identité avec photo, rubriques,
      couleurs) — vérifié par comparaison côte à côte en recette sur des candidatures réelles.
- [ ] Le PDF d'une nouvelle candidature, dans une église sans modification, est équivalent à
      celui d'aujourd'hui selon la même comparaison.
- [ ] Un Admin, un Super Admin ou un responsable / adjoint du PVS ajoute, modifie, réordonne,
      supprime des questions et des sections de son formulaire ; aucune autre église n'en est
      affectée.
- [ ] Les questions d'identité (prénom, nom, date de naissance, téléphone, email, photo) ne
      peuvent pas être supprimées ; prénom, nom, date de naissance et photo restent
      obligatoires ; leur libellé est modifiable.
- [ ] Un envoi sans téléphone ni email est refusé ; un envoi avec l'un des deux est accepté
      (sauf si l'église a rendu l'autre obligatoire).
- [ ] Un membre du PVS qui n'en est ni responsable ni adjoint consulte le formulaire sans pouvoir
      le modifier ni le mettre en ligne.
- [ ] Une modification enregistrée sans mise en ligne ne change pas le formulaire public ; la
      mise en ligne l'applique aux candidatures suivantes ; le brouillon peut être abandonné.
- [ ] Après modification du formulaire, une candidature reçue avant s'affiche (fiche du PVS,
      fiche du département, « Mon profil ») et s'imprime exactement comme à son envoi.
- [ ] Une question ajoutée par l'église apparaît sur la fiche et, si sa case est cochée, sur le
      PDF, à sa place dans sa section.
- [ ] Une question décochée « Afficher dans le PDF » n'apparaît pas sur le PDF.
- [ ] L'accueil d'une candidature crée ou rattache la fiche STAR avec le bon prénom, nom, date de
      naissance, téléphone, email et photo, quels que soient les libellés choisis par l'église.
- [ ] L'entretien (prise de rendez-vous, lien personnel, rappels, « Retrouver mon rendez-vous »)
      fonctionne sans changement.
- [ ] Le formulaire de candidature n'apparaît pas dans la liste des formulaires de l'église ; ses
      réponses ne sont lisibles qu'aux personnes qui lisent les candidatures aujourd'hui.
- [ ] Le Secrétaire n'a toujours aucun accès aux candidatures ni à leur formulaire.
- [ ] L'effacement d'une candidature efface ses réponses, sa photo et sa fiche figée.
- [ ] Toutes les candidatures existantes, quel que soit leur état (reçue, affectée, accueillie,
      confirmée, non retenue), restent consultables, téléchargeables et traitables après la mise
      en service.
- [ ] Les modifications du formulaire sont inscrites dans l'historique de l'église.

## Hors périmètre

- Éditeur de mise en page du PDF (choix des couleurs, colonnes, position des blocs) : la mise en
  page se déduit des sections du formulaire et de la case « Afficher dans le PDF ».
- Plusieurs formulaires de candidature par église (par département ou par ministère).
- Modifier les réponses d'une candidature déjà envoyée, par le candidat ou par le PVS.
- Recalculer une fiche ancienne selon une version plus récente du formulaire.
- Réglages des candidatures autres que le formulaire (durée d'observation, conservation,
  relances, adresses de copie) : inchangés.
- Le parcours après l'envoi (affectation, accueil, observation, confirmation, renvoi,
  entretien) : inchangé.
- Impression PDF des réponses des autres formulaires de l'église : rendue possible par cette
  évolution, mais non livrée ici.
- Traduction du formulaire en plusieurs langues.

## Décisions (2026-12-10)

- **Qui construit le formulaire** : Admin, Super Admin, responsables et adjoints du département
  Vie des STAR. Les autres membres du PVS le consultent.
- **Mise en ligne** : brouillon, aperçu, puis « Mettre en ligne » ; brouillon abandonnable.
- **Joindre le candidat** : au moins un téléphone ou un email ; l'église peut rendre l'un ou
  l'autre obligatoire.
- **Champs vides** : affichage actuel reproduit tel quel (fiche et PDF).
- **Consentement** : la section « Qui verra ta fiche ? » reste dans son principe (case
  obligatoire, durée de conservation tirée des réglages des candidatures) ; seule son
  introduction est modifiable par l'église.

## Questions ouvertes

- Livraison en lots sur une branche dédiée, une seule mise en production à la fin : les églises
  ne voient la bascule qu'une fois l'ensemble prêt et la comparaison des PDF validée en recette.
