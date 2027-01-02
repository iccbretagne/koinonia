# Changelog

Toutes les modifications notables de ce projet sont documentées ici.
Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).
Ce projet suit [Semantic Versioning](https://semver.org/lang/fr/).

## [Non publié]

### Ajouté

- **Demandes de la Navette** : pour le département Navette, la demande comptable demande la nature de la dépense (carburant, location, caution, péage…), le loueur (Super U Location par défaut), les litres ou les kilomètres. Une caution versée reste « à rendre » dans la file de la compta (liste « Cautions à rendre ») jusqu'à ce que la compta note sa restitution : montant rendu, date, note. Les statistiques montrent la Navette par nature. Un script reprend l'ancien registre en demandes archivées, sans double compte (runbook « Reprise du registre de la navette »).
- **Événement de billetterie sans billets** : dans les Règles d'un événement, la case « Billets nominatifs » (cochée par défaut) peut être décochée pour un événement où l'inscription sert seulement à compter les présents. Les emails n'envoient alors plus de billet et le rappel de la veille dit « Aucun billet à présenter : votre inscription suffit » ; « Ma réservation » liste les participants sans QR code ; l'onglet « Visuel du billet » et le bouton « Billet » des inscrits disparaissent ; une ancienne adresse de billet répond « introuvable ». Réglable aussi par l'assistant IA (`update_ticketing_event`), conservé à l'export, à l'import et à la duplication (spec 106).
- **Instance de démonstration** : jeu de données de démo (`npm run db:seed:demo`) sur la structure de la production, avec des personnes fictives aux prénoms tous différents et 5 à 10 personnes par équipe, dates relatives au jour du seed. Sur l'instance de démo seulement (`KOINONIA_DEMO=true`), un opérateur de démo connecté par Google (Super Admin d'office, ou compte désigné par un Super Admin, éventuellement jusqu'à une date) peut « Voir en tant que… » l'un des profils fictifs depuis le menu du compte, avec un bandeau pour changer de profil ou revenir à son compte ; chaque changement est journalisé. Le workflow Deploy Staging sait viser la recette ou la démo, avec un bandeau « Démo — données fictives » d'une autre couleur que celui de la recette. Mise en place : `docs/demo.md`.
- **Pilotage financier délégué** : une église peut confier ses comptes à la compta d'une autre (par exemple Saint-Brieuc ou Vannes à Rennes), sans y créer de rôle. Dans « Paramètres de l'église », l'Admin choisit ce qu'il confie (Consultation, Pilotage partiel, Pilotage complet, ou à la carte) et donne un code valable 24 heures, une seule fois ; l'Admin de l'autre église l'accepte et choisit les personnes, ou toute l'équipe compta. Le Super Admin peut aussi tout mettre en place directement. Tous les Admins des deux églises sont prévenus, et chacune peut y mettre fin à tout moment. Dans Finances, un bandeau dit toujours quels comptes sont affichés et permet d'en changer, et la « Vue régionale » montre ce qui attend dans chaque église, sans rien additionner. Ne se confient jamais : rouvrir un mois clôturé, la page de dons et l'IBAN, la trésorerie de la librairie, les rôles. **Opérateur** : si `ENABLED_MODULES` est renseignée, y ajouter `finance-delegation`.

### Modifié

- **Demandes comptables : les cases deviennent les boutons** (demande de la compta) : chaque case du haut (À traiter, À verser, Pièce demandée, À justifier, Validées, Rejetées) ouvre sa liste, et l'écran s'ouvre sur « À traiter » pour la compta (sur toutes ses demandes pour les autres). Le bandeau « À traiter » et les deux rangées de pastilles disparaissent : le type passe dans une liste à côté de la recherche, et Annulées, Archivées, Toutes et l'Arriéré deviennent des liens sous le tableau. Dans « À traiter », le bouton de chaque ligne dit l'étape (« Prendre en charge », « Valider »).
- **Pasteur : trésorerie et statistiques en consultation** : un profil pastoral de l'église voit l'entrée Statistiques (et le rapport exécutif) et consulte la trésorerie, sans saisie, export ni justificatif. La trésorerie rejoint la vue pastorale du menu.
- **Recette : données comptables fictives** : script d'opérateur `recette-seed-finance` (refusé hors recette) qui alimente une église en départements, demandes comptables et trésorerie fictives, et sait les retirer (`--purge`).
- **Statistiques comptables : période au choix et rapport exécutif** : en tête de l'écran, le montant demandé de la période avec Mois, Trimestre, Année ou Dates libres, et des flèches pour remonter dans le passé (jusqu'à 10 ans). La période suit l'adresse de la page et la tendance s'aligne sur elle (6 à 24 mois). Nouveau « Rapport exécutif » à imprimer ou enregistrer en PDF : chiffres clés comparés à la période précédente, faits marquants, évolution mensuelle, départements, suivi de l'argent versé et paiements en retard, pour une seule église.
- **Navette : retour aux demandes comptables** : l'entrée « Navette » quitte les menus (Finances, « Mes demandes », Accueil, recherche). Les dépenses de la navette passent par les demandes comptables, comme celles des autres départements, et ses avances suivent maintenant la règle commune des justificatifs après versement. Ses versements passés ne sont jamais proposés en arriéré. Le registre reste ouvert à son adresse pour l'historique, avec les mêmes droits.
- **Tableau de bord de la trésorerie** (d'après la maquette de la compta) : quatre chiffres (disponible, solde après les demandes comptables en attente, entrées, sorties), entrées et sorties des six derniers mois, « À faire » (arbitrer les demandes en attente, solde négatif, mois à clôturer, chèques à remettre, budget), la dernière collecte par catégorie et les dernières sorties, puis le solde de chaque compte. Les demandes en attente (soumises ou en traitement) sont lues par la page, la trésorerie n'important pas la comptabilité (ADR-0027).
- **Rôles Comptable et Référent soins pastoraux** : comme Admin et Secrétaire, ils s'attribuent et se retirent par un Admin de l'église (ou le Super Admin), plus par le Secrétaire ; les personnes déjà nommées gardent leur rôle.
- **Fonctions des départements** : Secrétariat, Intégration, MSDP, Vie des STAR, Pôle formation, Navette et Librairie se règlent par un Admin de l'église ; le Secrétaire garde les autres.
- **Suivi des arrivants** : le téléphone, l'email et les notes ne s'affichent qu'à l'équipe d'intégration ; le pôle formation coche les jalons à partir du nom.
- **Réservation de billetterie** : 20 participants actifs au plus par réservation, ajouts compris.
- **Connexion d'un assistant IA** : l'écran d'autorisation met en avant l'adresse qui recevra l'accès, et les actions qui remplacent ou retirent des données sont annoncées comme telles à l'assistant.
- **Visuels** : une nouvelle version suit les mêmes règles de type et de taille que le premier dépôt ; un SVG ouvert seul se télécharge, son aperçu ne change pas.

### Corrigé

- **Super Admin aussi Ministre ou Responsable** : le droit le plus large l'emporte partout. Il choisit n'importe quelle église dans le sélecteur, même sans y avoir de rôle, et y gère ministères, départements et accès sans être limité à son autre rôle. Même correction pour un Admin aussi Ministre (Départements) et, dans la compta, pour un Ministre aussi responsable d'un département d'un autre ministère.
- **Ministères** : créer, renommer ou supprimer un ministère revient à l'administration de l'église, comme l'écran l'affichait déjà.
- **Comptabilité à plusieurs** : quand deux personnes valident la même demande ou confirment la même remise au même moment, une seule décision compte ; l'autre est invitée à recharger la page. Plus de tranche en double.
- **Pilotage financier délégué** : le journal garde l'église d'origine même si la personne a aussi un autre rôle dans l'église pilotée ; sans accès à la trésorerie, on ne retire plus une ligne de son registre et on n'y voit plus le total des demandes en attente.
- **Emails d'intégration et de suivi** : un nom contenant des caractères spéciaux s'affiche tel qu'il a été saisi.

## [v1.60.0] - 2026-12-31

### Ajouté

- **Billet d'un participant depuis l'administration** : dans l'onglet « Inscrits » d'un événement de billetterie, un bouton « Billet » sur chaque participant actif ouvre son billet (affichage, impression, PNG/PDF si un visuel est publié) et permet d'en copier ou partager le lien, par exemple pour une personne qui n'a pas reçu l'email. Réservé à l'organisation et à la trésorerie, comme « Renvoyer le récapitulatif » ; le lien ne donne accès qu'à ce billet.

## [v1.59.1] - 2026-12-30

### Corrigé

- **Première date d'une série d'événements** : le premier culte d'une série récurrente (par exemple le 10 janvier) manquait dans « Mes disponibilités », la collecte et les relances de disponibilités, la déclaration d'absence ciblée, les réponses de l'assistant (planning, réservations de salle) et les outils des assistants IA (planning, compte rendu, photos, doublons à la création). Cette date porte `isRecurrenceParent` mais reste un vrai événement daté : plus aucune de ces lectures ne l'écarte.
- **Date limite de planification d'une série** : un délai choisi (« 2 jours avant »…) donne maintenant à chaque occurrence sa propre date limite. Jusqu'ici, l'écran envoyait aussi la date calculée pour la première occurrence, et toute la série recevait cette date fixe. Même règle pour une demande d'ajout d'événement approuvée. Les séries déjà créées gardent leur date limite : la corriger depuis la première date (crayon, Enregistrer, « Modifier toute la série »).
- **Bouton « Série »** : présent aussi sur la première date d'une série. Il ouvre la fiche avec un repère « Série : N dates du … au … » et la portée « Cet événement et les suivants » présélectionnée ; « Configurer » garde la portée d'un seul événement.

## [v1.59.0] - 2026-12-30

### Ajouté

- **Numéros de téléphone vérifiés partout** : chaque champ téléphone de Koinonia (demandes de rendez-vous, « Rejoindre », nouveaux convertis, suivi des arrivants, fiches STAR et discipolat, demandes d'accès, billetterie, librairie, formulaires et candidatures) refuse maintenant un numéro incohérent (trop court, trop long, lettres, indicatif inconnu), à l'écran comme sur le serveur. Un numéro sans indicatif est lu comme français ; un numéro étranger s'écrit avec son indicatif (« +225… » ou « 00225… »). Le numéro reste enregistré tel qu'il a été saisi. Contrôle par longueur possible pour chaque pays (`libphonenumber-js`), pour qu'une nouvelle plage de numéros reste acceptée sans attendre une mise à jour. Composant `PhoneInput` et fonctions `@/lib/phone`.

### Modifié

- **Caisse de la librairie** : l'ordinateur ouvert par « Changer de vendeur » (QR code) ne donne accès qu'à la librairie, pendant 12 heures au plus. Le reste de Koinonia s'ouvre depuis son propre appareil. **Opérateur** : à la mise à jour, les comptes qui ont déjà utilisé cette connexion rapide doivent se reconnecter une fois.
- **Hors ligne** : seuls les écrans de contrôle et de restauration de la billetterie restent disponibles sans réseau. Les autres pages ne sont plus gardées sur l'appareil.
- **Demandes d'accès et fiches STAR** : le département et le ministère demandés doivent correspondre, et personne ne valide sa propre demande, sauf un Admin. L'email d'un membre d'une équipe à accès (Intégration, MSDP, Librairie, Navette…) se change dans le périmètre de cette équipe ou par l'administration. Le compte d'un membre du Secrétariat, de l'Intégration, du MSDP, de la Vie des STAR ou du Pôle formation se lie après validation.
- **Planification des rendez-vous pastoraux** : le motif n'est plus affiché.
- **Profils pastoraux** : le compte ou l'email d'un profil qui supervise une autre église se change par le Super Admin.

### Corrigé

- **Téléphone obligatoire pour toute demande de rendez-vous pastoral** : le serveur refuse désormais une demande de rendez-vous sans numéro, y compris depuis le formulaire « Demander un rendez-vous » d'un compte connecté (seul l'écran l'exigeait jusqu'ici). Un numéro fait seulement d'espaces est refusé partout : rendez-vous connecté, formulaire public de rendez-vous et formulaire « Rejoindre ».
- **Onglets sur téléphone** : un appui sur un onglet pendant le chargement de la page n'est plus perdu quand la barre a déjà été défilée.

- **Calendrier sur téléphone : toucher un jour l'ouvre** : dans la vue Mois, un jour qui porte des événements se touche ; la liste sous la grille ne montre alors que ce jour (« Voir tout le mois » pour revenir), au lieu d'obliger à dérouler tout le mois.
- **Planning : confirmation avant un double service** : placer un STAR déjà en service le même jour dans un autre département ouvre une confirmation qui nomme ce département (« Placer quand même » / « Ne pas placer ») ; le responsable garde la main. La mention sur la ligne devient une pastille visible « Déjà en service ce jour-là ».
- **Planning et disponibilités : le rouge est réservé à « Pas disponible »** : « Sans réponse · en retard » passe en neutre (icône et libellé conservés), pour que « Pas disponible » ressorte.
- **« Répondre pour… » : recherche et tri** : la liste des STAR est triée par prénom, comme elle s'affiche, et une recherche par prénom ou nom (sans accents) apparaît au-delà de 8 STAR.

## [v1.58.0] - 2026-12-26

### Ajouté

- **Carnet d'entretiens pastoraux** (spec 105, [ADR-0039](docs/adr/0039-chiffrement-notes-pastorales.md)) : sous « Pastoral › Mes entretiens », le berger, le pasteur ou l'accompagnant MSDP note ses entretiens par personne accompagnée (date, type, compte rendu, sujets de prière), ajoutée par son nom ou depuis un rendez-vous ou un suivi qui lui est confié. Il exporte en PDF l'historique d'une personne, ou de plusieurs à la fois (un PDF unique ou un PDF par personne dans une archive ZIP), sur une période au choix. Il peut transmettre une copie de notes à un autre accompagnant, prévenu sans le contenu. **Seul l'auteur lit son carnet** : aucun rôle n'y accède, Admin et Super Admin compris. Noms et contenus sont chiffrés en base (AES-256-GCM) : une sauvegarde ou une copie de la base ne les révèle pas. **Opérateur** : poser `PASTORAL_NOTES_KEY` (`openssl rand -base64 32`) et la sauvegarder hors du serveur ; sans elle, le carnet est indisponible ([configuration](docs/deploiement/configuration.md#clé-du-carnet-dentretiens-pastoraux)).
- **Repère « Vue pastorale »** (#882) : en vue pastorale, un repère « Vue pastorale » reste affiché en haut de l'écran : une pastille dans la barre du haut sur ordinateur, un bandeau sous cette barre sur téléphone. Un appui explique que certains écrans de gestion (trésorerie, page de dons, grille des départements, billetterie…) sont masqués sans que les droits changent, et propose « Passer en vue classique » à qui a aussi un rôle dans l'église. Un message, affiché une seule fois par appareil sur l'Accueil, rappelle ce changement de vue. L'assistant répond à « je ne vois pas la Trésorerie » et explique la vue pastorale.

## [v1.57.2] - 2026-12-22

### Modifié

- **Messages de commit vérifiés** (#873) : le format [Conventional Commits](https://www.conventionalcommits.org/fr/v1.0.0/) devient obligatoire. Le hook `commit-msg` (husky) refuse un message non conforme au moment du commit, et le job CI `commitlint` vérifie chaque commit et le titre de chaque PR. Les règles sont dans `commitlint.config.mjs` et CONTRIBUTING.md § 6.
- **Version calculée à partir des commits** (#873) : le workflow Release (semantic-release, sur le modèle du template To Be Continuous) ne demande plus de numéro. Il le déduit des commits depuis le dernier tag : `feat` donne une version mineure ; `fix`, `perf` et `chore(deps)` un correctif ; `!` ou `BREAKING CHANGE:` une version majeure. Il écrit ensuite la version et la section du CHANGELOG (« Non publié », ou des notes générées si elle est vide), committe `chore: release vX.Y.Z`, pose le tag et crée la GitHub Release. Une case « Simulation » affiche la prochaine version sans rien publier. Il n'y a plus de PR de release. Prérequis : `RELEASE_TOKEN` doit pouvoir pousser sur `main`.

### Sécurité

- **Dépendance `mysql2` mise à jour en 3.27.0** : elle corrige une injection SQL possible lorsque le serveur est en mode `NO_BACKSLASH_ESCAPES` ([GHSA-f763-mv98-7rv9](https://github.com/advisories/GHSA-f763-mv98-7rv9)). Cette dépendance n'est chargée que par l'outil en ligne de commande `prisma`, et l'application se connecte par le pilote `mariadb`. La faille bloquait l'étape `npm audit` de la CI.

## [v1.57.1] - 2026-12-21

### Corrigé

- **Planning : le dernier jour d'une période d'indisponibilité est pris en compte.** Une indisponibilité qui finit le jour d'un événement, en particulier une indisponibilité d'un seul jour, n'était pas prise en compte : la grille affichait « Sans réponse » au lieu d'« Indisponible », et ni l'alerte au responsable ni le désistement automatique ne partaient. Les périodes déjà saisies sont prises en compte sans les ressaisir ; les services déjà planifiés sur ces jours restent à remplacer par le responsable. (PR #876.)
- **Formulaires publics : échec de la vérification anti-robot affiché.** Quand le widget Cloudflare Turnstile échoue (par exemple sur un site d'événement dont l'hôte n'est pas déclaré dans le widget), un message avec le code Cloudflare s'affiche au lieu d'un bouton « Valider » grisé sans explication. La documentation de déploiement liste les hôtes à déclarer pour les sites d'événement. (PR #872.)

## [v1.57.0] - 2026-12-11

### Ajouté

- **Billetterie : options réservées à des tranches d'âge** (spec 104) : une option par participant peut n'être proposée qu'à certaines tranches (par exemple menus adultes pour Adulte et 12–17 ans, menu enfant pour Enfant et Moins de 3 ans). Le formulaire et la page de réservation n'affichent que les options de la tranche du participant et retirent d'office les choix devenus impossibles quand la tranche change ; le serveur refuse une option fermée à la tranche. Réglage dans l'onglet Options (« Proposer seulement aux tranches d'âge… »), par l'assistant IA (`ageGroups`), et repris à l'export, l'import et la duplication. Sans réglage : option proposée à tous.
- **Billetterie : rang d'affichage des options par l'assistant IA** : `edit_ticketing_option` accepte `position`, pour réordonner les options sans les supprimer ni casser leurs dépendances ; l'onglet Options propose aussi « Rang d'affichage ».

### Corrigé

- Billetterie : à la libération d'une option non réglée, les options qui en dépendaient (dessert, mode de consommation d'un menu libéré) sont libérées avec elle, au lieu de rester seules sur la réservation. (PR #869.)

## [v1.56.0] - 2026-12-11

### Modifié

- **Site d'événement : bouton « S'inscrire » dans l'en-tête.** Le pictogramme « personne » de l'en-tête, qui menait déjà à la page d'inscription, devient un bouton explicite (billet + « S'inscrire ») en couleur d'accent du thème, toujours visible sur ordinateur et téléphone, hors du menu. Son libellé se règle dans l'onglet Site (« Bouton d'inscription ») et par l'assistant IA (`bookingLabel` du thème). Inscriptions fermées : bouton contour « Ma réservation » vers la même page (retrouver sa réservation) ; événement terminé : aucun bouton. La page Billetterie peut être retirée du menu (« Dans le menu ») sans perdre l'accès aux inscriptions. Sur la page d'inscription, « Retrouver ma réservation » devient un vrai bouton (contour, loupe), plus visible. Adresses et parcours de réservation inchangés. (PR #867.)

## [v1.55.0] - 2026-12-11

### Ajouté

- **Formulaire de candidature au service paramétrable** (spec 103, ADR-0038) : dans « Candidatures › Formulaire », l'équipe Vie des STAR adapte le formulaire de son église (sections, questions, libellés de fiche, « Afficher dans le PDF ») avec brouillon, aperçu et mise en ligne. Chaque candidature garde la version qu'elle a remplie : fiche, « Mon profil » et PDF restent fidèles. Sans modification, le formulaire et les fiches existantes sont inchangés. (PR #863, tests e2e PR #864.)
- **Billetterie : choix obligatoires et options conditionnelles** (spec 101, ANO-09) : une option ou un groupe au choix unique peut être exigé (plus de « Aucun ») et une option peut n'être proposée que si une autre est choisie. Le formulaire masque et retire d'office ce qui n'est pas proposé ; le serveur refuse un panier incomplet ou incohérent. Dans un groupe facultatif, choisir un menu exige le plat sans le présélectionner. Les règles suivent l'export, l'import, la duplication et l'assistant IA ; sans réglage, rien ne change. (PR #857 à #860.)
- **Accueil et suivi à deux pistes** (spec 100) : une fiche par personne reçue, avec la piste **Intégration** (équipe d'accueil puis berger : confiée, recontactée, familles comprises, groupe WhatsApp, intégrée) et la piste **MSDP** (référent, recontact, formation, terminé), suivies en parallèle. Appeler et WhatsApp en un geste ; sur téléphone, pistes en onglets (celle du lecteur d'abord). Le référent MSDP voit l'intégration repliée ; l'équipe d'intégration voit seulement si le suivi MSDP est pris en charge ; le berger voit le nom du référent, et les étapes et formations si le référent les lui ouvre.
- **Accueil du dimanche** (Personnes › Intégration) : le téléphone du conseiller pendant l'accueil — comptage de la section Intégration du compte rendu de l'événement du jour (même donnée que le compte rendu), QR du formulaire, saisie rapide d'un nouveau converti, formulaires du jour en direct (non envoyés anonymes).
- **Formulaire nouvel arrivant par étapes** : Identité, Recontact, Coordonnées (sans email ; quartier ou commune), Situation (première venue, appel au salut, souhait sans jargon dont « Autre chose »), Récapitulatif avec le consentement en une ligne et « En savoir plus ». Enregistré à chaque étape à l'état « non envoyé » (jamais l'appel au salut), effacé après 7 jours ; statistiques « Où le formulaire s'arrête ».
- **Nouveaux convertis** (file MSDP, quitte Pastoral) et **saisie rapide** par l'équipe MSDP, avec recherche d'une fiche existante pour rattacher sans doublon. **Supervision** pour les responsables.
- **Suivi des arrivants paramétrable** (spec 102) : l'onglet « Parcours » devient **« Suivi des arrivants »** (« Suivi » dans le menu). Chaque église règle ses jalons dans les paramètres de l'intégration : libellé, description, étapes (Formation : PCNC 001 « Bienvenue dans le royaume », 101, 201, RTT par défaut), seuil « au moins N étapes » et équipes qui cochent (intégration, pôle formation, MSDP, référent). Un jalon est « en cours » tant que son seuil n'est pas atteint (pastille « Formation 2/4 », la Formation ne disparaît plus des pastilles) ; un jalon déjà coché s'archive sans perdre l'historique. Statistiques par jalon (atteints, en cours, délai médian, étapes) et par mois d'ouverture, aussi dans les statistiques du suivi pastoral. Les dates déjà saisies sont reprises.

### Modifié

- **Paramètres de l'intégration** rangés en trois onglets — « Jalons du suivi », « Formulaire d'accueil », « Relances » —, chacun avec son propre enregistrement et sa propre adresse (`?onglet=`).
- Pastoral › « Suivi pastoral » devient **« Soins pastoraux »** (rendez-vous seulement) ; « Dossiers d'intégration » devient **« Nouveaux arrivants »** ; « Portail d'accueil » devient **« Portail des nouveaux »** (adresse publique inchangée). Les liens déjà envoyés pour un suivi MSDP ouvrent la fiche de la personne.
- Page de suivi d'un nouveau converti : coordonnées et lien vers le dossier d'accueil. (Lot 0, PR #854.)

### Corrigé

- Site d'événement et portail : l'image d'en-tête n'est plus coupée sans recours sur grand écran. Le thème propose « Affichage de l'en-tête » (bandeau, par défaut, ou image entière jamais recadrée) et « Partie gardée visible » (haut, centre, bas) quand le bandeau recadre ; mêmes réglages pour l'assistant IA. Sans réglage, rendu inchangé. (ANO-02, PR #862.)

## [v1.54.1] - 2026-12-08

### Corrigé

- Billetterie : « Aperçu » partage désormais l'adresse du site de l'événement quand il est en ligne ; le lien d'inscription reste proposé en second. (PR #853.)
- Suivi d'un nouveau converti : la page affiche les coordonnées de la personne et les liens vers son dossier d'accueil et son parcours, selon les droits de chacun. (PR #854.)

### Sécurité

- Dépendances : `unzipper` forcé en 0.12.5 (alerte GHSA-2756-j7rr-9464). (PR #854.)

## [v1.54.0] - 2026-12-07

### Ajouté

- Librairie, connexion rapide à la caisse : « Changer de vendeur » affiche un QR code ; le vendeur suivant le lit avec son téléphone, déjà connecté à Koinonia, confirme, et la caisse s'ouvre à son nom pour 12 h sans repasser par Google. Code valable 2 minutes, à usage unique, inutilisable sans l'ordinateur qui l'a affiché, réservé à qui peut vendre dans l'église, journalisé. La reconnexion Google reste proposée. (Spec 097, lot 8f, ADR-0037, PR #848.)
- Librairie, poste de caisse enregistré : un responsable enregistre une fois l'ordinateur de la caisse (Paramètres › Postes de caisse) ; son lien de démarrage, l'adresse de Koinonia suivie de `/caisse`, affiche alors directement le QR même quand personne n'est connecté. Ailleurs, le lien ne propose que la connexion Google. Postes listés et retirables. (Spec 097, lot 8f, PR #848.)
- Billetterie : purger les réservations de test d'un événement avant son ouverture (aperçu chiffré puis confirmation ; paramétrage, équipe, site et billet conservés ; impossible une fois clôturé), aussi par l'assistant IA. (Spec 099, PR #847.)

### Modifié

- **Tranches d'âge communes à Koinonia**, affichées par leurs bornes : moins de 18 ans, 18–35 ans, 35–65 ans, plus de 65 ans, pour la librairie, l'intégration (dossier, formulaire « Rejoindre », statistiques, export) et les demandes de rendez-vous pastoral. Les anciennes tranches chiffrées des ventes de la librairie sont reclassées par la migration ; les demandes de rendez-vous passées gardent leur texte. (Spec 097, lot 8f, PR #848.)
- Librairie, encaissement : le profil de l'acheteur (genre, tranche d'âge, STAR) se note en tête de la fenêtre, d'un toucher ; « Non renseigné » par défaut. Genre : Femme ou Homme ; « Couple » n'est plus proposé mais reste lisible sur les ventes passées. (Spec 097, lot 8f, PR #848.)
- Librairie, scanner : plein écran sur téléphone (deux colonnes sur ordinateur), cadre de visée, envoi du panier toujours en bas. (Spec 097, lot 8f, PR #848.)
- Dépendances : mises à jour mineures et correctifs (Next.js 16.5, AWS SDK, lucide-react, recharts, sharp, Playwright…). (PR #846.)

### Corrigé

- Librairie, scanner : la caméra s'ouvrait mais lisait mal les codes-barres sur iPhone et sur ordinateur (réglages de lecture perdus à chaque image). Les codes se lisent désormais aussi tenus en travers, en lumière faible ou un peu flous. (PR #848.)
- Événements : sur certaines séries, « Série » menait à une page introuvable quand l'événement parent avait été supprimé ou retiré de la série. La prochaine occurrence devient désormais le parent, et la migration répare les séries déjà touchées. (PR #850, issue #849.)

## [v1.53.0] - 2026-12-06

### Ajouté

- Finances : « Modifier » une demande comptable tant que la comptabilité ne l'a pas prise en charge (« En attente »), au lieu de l'annuler puis de la soumettre de nouveau. Seul le demandeur modifie le type, l'intitulé, la description, le montant et le département ; les pièces jointes restent gérées sur la fiche. Une prise en charge entre-temps l'emporte ; une note issue de la navette ne change que d'intitulé et de description, une demande récurrente garde son département, un complément reste plafonné au dépassement. La comptabilité est prévenue à chaque modification, la fiche affiche « modifiée le … » et l'historique garde les valeurs avant et après. (Spec 098, PR #844.)

### Modifié

- Fiche d'une demande comptable : actions du demandeur et de la comptabilité réunies dans un seul bloc « Actions », au plus deux visibles, les autres dans le menu « ⋯ ». (Spec 098, PR #844.)

## [v1.52.0] - 2026-12-05

### Ajouté

- Librairie : série et tome d'un livre (champs « Série » et « Tome » de la fiche). Le tome reste visible dans une pastille à côté du titre sur tous les écrans, téléphone compris (caisse, scanner, catalogue, stock, réservations, commandes, vitrine), la série s'affiche en dessous, et les textes (ventes, statistiques, exports, emails) écrivent « Titre — Tome N ». Les livres repris d'eLib sont séparés à la migration. (Spec 097, lot 8e, PR #842.)
- Librairie : le scanner cherche aussi par titre, série, tome ou auteur, pour les livres sans code-barres ; toucher un résultat équivaut à le scanner. (Spec 097, lot 8e, PR #842.)

### Modifié

- Librairie : une seule recherche pour tous les écrans (sans accents, « tome 2 » vise exactement ce tome). (PR #842.)
- Déploiement : l'en-tête `Permissions-Policy` du proxy doit autoriser `camera=(self)` pour le scanner (`docs/deploiement/serveur.md`). (PR #842.)

## [v1.51.0] - 2026-12-05

### Ajouté

- Librairie de l'église (réintégration d'eLib), dans « Ressources » › « Librairie », désactivable : catalogue (livres, packs, couvertures, thèmes, recherche ISBN), stock par origine (lots de réception avec lien Metanoia, ajustements relus, inventaire), caisse au comptoir sous le compte de chaque bénévole (ventes immuables, avoirs, clôture et validation de la journée, moments de service), scanner sur téléphone (panier, stock, réception), réservations et vitrine publique `/librairie/<église>` (coupée par défaut, consentement daté, « Plus que N » sous le seuil de stock faible), commandes entre églises par sachets, trésorerie de la librairie (espèces, Wero, dû aux origines, reversements, remises repris par la trésorerie de l'église) et statistiques (tableau de bord, Data Studio, export). Équipe = département de fonction « Librairie » : ses membres vendent, consultent et commandent, ses responsables et adjoints gèrent et tiennent la trésorerie. Permissions `bookshop:view`, `sell`, `manage`, `treasury`, `order`. (Spec 097, ADR-0036, PR #820 à #839.)
- Reprise des données d'eLib par script d'opérateur (`097-import-elib`, essai à blanc, écriture, bascule contrôlée ; mode reprise en lecture seule jusqu'à la bascule). Voir le runbook. (Spec 097, lot 2.)
- Accueil : carte « Librairie » (état de la caisse et actions en attente) et raccourci pour l'équipe ; la recherche (⌘K) mène directement aux écrans de la librairie. (Spec 097, lot 8d, PR #837.)

### Modifié

- Dépendances : mises à jour mineures et correctifs (AWS SDK, react-pdf, lucide-react, recharts, swagger-ui…). (PR #815.)

## [v1.50.0] - 2026-12-01

### Ajouté

- Import de photos piloté par un assistant IA : l'assistant (MCP) liste ou crée l'événement médias, ouvre un ticket d'import (`kmi_`, 6 h, 2 000 photos) en aperçu puis confirmation, et le script `koinonia-import-photos.ps1` envoie les photos retouchées directement depuis le PC. Photos validées d'office au nom de la personne, section « Imports par l'assistant » sur la page de l'événement, ticket révocable, tâche cron `media-import-maintenance`. (Spec 095, ADR-0035, PR #816.)
- Export de photos piloté par un assistant IA : l'assistant ouvre un ticket d'export (`kme_`, 6 h, 2 000 photos) en aperçu puis confirmation, et le script `koinonia-export-photos.ps1` télécharge les photos validées d'un événement médias dans un dossier du PC ou du NAS (simulation, reprise, jamais d'écrasement). Section « Exports par l'assistant » sur la page de l'événement, ticket révocable, tâche `media-import-maintenance` étendue. (Spec 096, ADR-0035, PR #818.)

### Modifié

- Photos d'un événement médias : l'écran refuse désormais un fichier dont le contenu réel n'est pas JPEG, PNG ou WebP (par exemple un HEIC renommé en `.jpg`) et enregistre la taille réelle du fichier. (Spec 095, PR #816.)

## [v1.49.0] - 2026-11-29

### Ajouté

- Portail d'accueil des nouveaux arrivants : page publique `/bienvenue/<église>` préparée et publiée depuis « Personnes » › « Portail d'accueil » (thème, pages, images, rendez-vous de la semaine, chaîne WhatsApp, boutons vers les démarches existantes), avec QR code. Module `portal`, permission `portal:publish`. (Spec 094, ADR-0034, PR #805, #806, #809.)
- Guide du conseiller : contenu privé de l'équipe d'intégration, des bergers et de l'administration, avec brouillon et publication, recherche, listes à cocher, messages à copier et documents PDF. (Spec 094, PR #810.)
- Outils pour assistants IA (MCP) sur le portail et le guide, en aperçu puis confirmation ; aucun accès aux dossiers ni aux données des nouveaux arrivants. (Spec 094, PR #811.)
- Formulaire « Rejoindre » : information sur les données et, si l'église l'active, choix de l'intention (découvrir, être accompagné, rejoindre une Famille), avec le statut « Accompagnement terminé » pour les parcours sans Famille. (Spec 094, PR #808.)

### Modifié

- **Formulaire « Rejoindre » : le consentement au traitement des données est désormais obligatoire.**
- Sites d'événement : nouvelles mises en page (cartes, programme, liens, colonnes, apparition des bandes) ; sur un bandeau avec image de fond, les calques ne recouvrent plus le texte. (PR #805, #806, #812.)
- Assistants IA, sites d'événement : un lot de modifications est résumé et contrôlé opération par opération, et un champ sans effet est refusé. (PR #811.)

### Corrigé

- Assistant IA, sites d'événement : renommer une page hors menu ne la remet plus au menu, et changer la couleur du texte d'une bande ne réinitialise plus son fond. (PR #807.)
- Contraste du bandeau du formulaire « Rejoindre ». (PR #812.)
- Comptes rendus : les dates et heures s'affichent à l'heure de Paris, quel que soit l'appareil, et la liste ne se recharge plus à l'ouverture à cause d'un écart avec le serveur. (PR #813.)

## [v1.48.0] - 2026-11-28

### Ajouté

- Raccourcis de l'Accueil adaptés au rôle : au plus six, pris dans le travail du rôle principal, puis des autres rôles et des équipes (Navette, Vie des STAR, Captation audio, Photos et Production média, Intégration, Billetterie, Questionnaires). Ils proposent aussi les gestes fréquents de la recherche (déclarer une absence, nouvelle demande, nouvel événement, nouvelle demande comptable, nouvelle saisie de trésorerie). Aucun ne répète la barre du bas ni une file du bloc « À traiter ». « Mon profil » sort des raccourcis. Aucun droit nouveau : chaque raccourci vient de la navigation déjà autorisée. (Spec 093, PR #802.)

### Corrigé

- « Calendrier de l'église » partout : raccourci de l'Accueil, lien « Voir tout le calendrier », titre de l'écran `/evenements` et lien de l'assistant gardaient « Agenda de l'église ». (PR #801.)

## [v1.47.0] - 2026-11-28

### Ajouté

- Navigation par métier : 11 espaces (Accueil, Planning, Événements, Pastoral, Personnes, Demandes, Finances, Médias, Ressources, Administration, Plateforme réservée au Super Admin), une seule définition partagée par la barre latérale, la barre du bas, le panneau « Plus », le fil d'Ariane et la recherche ⌘K. Barre du bas selon le rôle principal (priorité fixe), bloc « À traiter » sur l'Accueil (chaque chiffre est celui de l'écran qu'il ouvre), chevron retour vers l'écran parent sur mobile. (Spec 092, ADR-0033, PR #787 à #791.)
- Vue pastorale gardée comme filtre de la navigation commune : lecture des comptes rendus et des demandes comptables sans action, pièce jointe ni export. « Mes demandes » et la demande de rendez-vous pastoral ouverts à tout compte de l'église (email du compte, 5 demandes par heure). (Spec 092, PR #790.)
- Écran refusé : vraie réponse HTTP 403 et page « Accès refusé » commune, avec retour à l'Accueil. (PR #793.)
- Tests de bout en bout Playwright : navigation par rôle, accessibilité (axe), retour mobile, accès refusés, redirections, lecture pastorale ; exécutés par la CI. (PR #786, #793.)
- Design system : nouveaux composants `Menu` (actions « ⋯ », feuille du bas sur mobile), `SegmentedControl` (changer la vue d'une page), `Switch` (interrupteur), `RadioGroup` (choix unique, en liste ou en pastilles) et `FileInput` (sélecteur de fichier en bouton), et mode piloté par état de `Tabs` (onglets reliés à leur panneau). Fiches dans `docs/design-system/components/`.
- Assistant de prise en main : base de connaissance enrichie (administration de l'église, plateforme, vue pastorale, audio, campagnes, comptabilité, navette, formulaires, intégration, discipolat, emploi, salles), libellés alignés sur la nouvelle navigation, trois fiches de données ajoutées et jeu d'évaluation étendu à tous les rôles. (PR #799.)
- Documentation : `CONTRIBUTING.md`, carte `docs/README.md`, guide de déploiement `docs/deploiement/` (pipeline, release, retour arrière, variables d'environnement, tâches cron, runbooks), README réécrit et faits périmés corrigés. (PR #800.)

### Modifié

- Adresses alignées sur les espaces (`/evenements`, `/finances`, `/personnes`, `/plateforme`…) : chaque ancienne adresse redirige (307, temporaire) vers la nouvelle, requête conservée, pages seulement — jamais l'API, les liens publics à jeton ni les sites d'événement. Un module coupé répond 404 aux deux adresses. « Calendrier de l'église » devient un seul écran `/evenements`. Le script manuel `dist/092-rewrite-stored-paths.mjs` réécrit les liens mémorisés (notifications, messages système, aide de l'assistant), à blanc par défaut, avec sauvegarde et restauration — voir `docs/deploiement/runbooks.md`. Service worker `koinonia-v7` : rouvrir une fois en ligne les écrans hors ligne de la billetterie. (Spec 092, PR #791, #792.)
- Interface entière mise en conformité avec le design system : liens internes et actions distingués (liens `next/link`, boutons pour les actions), contrôles refaits à la main remplacés par les composants communs (champs, listes, interrupteurs, choix, fichiers, onglets, menus d'actions), couleurs sur les seuls tokens sémantiques (clair et sombre), cibles tactiles de 44 px sur mobile, focus clavier visible, libellés de bouton à l'infinitif et « … en cours » pendant l'envoi, squelettes de chargement y compris sur les pages publiques, et fil d'Ariane nommé sur toutes les pages connectées (plus de « Détail »). Le lecteur audio de la page publique d'écoute se pose en bas de l'écran, faute de barre du bas.

### Sécurité

- Assistant IA connecté (MCP), billetterie : la liste des inscrits n'est plus lisible que par l'Organisateur, le Trésorier et l'Observateur, comme à l'écran ; l'Accueil et la Restauration ne voient plus, dans le détail d'une réservation, que leurs entrées ou retraits, sans nom du contact ni soldes, et l'Accueil ne reçoit plus les montants de la restauration. Les noms et textes saisis par d'autres personnes (formulaires publics compris) sont nettoyés et cités, et le serveur rappelle à l'assistant que ce sont des données, jamais des consignes. Au plus 10 images de site en attente. (PR #798.)

## [v1.46.0] - 2026-11-27

### Ajouté

- Campagnes de collecte : deux messages adressés à tout le groupe dans « Communication » — annonce de lancement (questionnaires et destinataires sollicités, échéance, lien vers les questionnaires) et clôture avec remerciements (avancement final, services ayant répondu). Modèles personnalisables par campagne. (Spec 091, PR #783.)

## [v1.45.0] - 2026-11-27

### Ajouté

- Campagnes de collecte (module `campaigns`, désactivable) : questionnaires importés depuis une définition JSON (aperçu puis confirmation, bloqué si des réponses seraient perdues), remplis par des responsables avec sauvegarde automatique et qualificatifs (estimation, à rechercher, sans objet, NSP), pièces jointes vérifiées par contenu, règles de cohérence non bloquantes. Le gestionnaire suit l'avancement, relance, demande une correction, valide (case « validé par la Pasteure »), exporte en XLSX ou CSV et clôture. Répondants avec compte ou, par exception, par lien personnel `/collecte/<jeton>`. Relance automatique J-2 et purge des fichiers après la clôture. Définition du bilan F9 2026 fournie et mode d'emploi (`docs/campagnes-f9-2026.md`). (Spec 090, ADR-0032, PR #780.)
- Campagnes de collecte, évolutions : messages de communication à copier (demande, point d'avancement, relances, modèles par campagne ; rien n'est envoyé), rouvrir une contribution soumise ou annuler une validation, remplacer un répondant, échéance par contribution, préparation de l'ouverture, suivi « Exploitable » avec filtres, aperçu répondant, export de la définition, duplication et éditeur graphique des campagnes. L'assistant IA connecté lit le contrat d'import et la structure, exporte la définition et rouvre une contribution (aperçu puis confirmation). (Spec 091, PR #781.)

## [v1.44.0] - 2026-11-25

### Ajouté

- Comptabilité : une demande close (validée, entièrement remise, justificatifs soldés ou jamais attendus) sort d'office de la liste et se retrouve sous le filtre « Archivées ». La compta peut aussi archiver à la main une demande validée, rejetée ou annulée, puis la désarchiver. Toute action qui l'attend la ramène dans la file. (Spec 089, PR #778.)
- Comptabilité : bouton « Voir » sur chaque pièce (PDF ou image), qui l'ouvre dans le navigateur sans la télécharger. (Spec 089, PR #778.)
- Comptabilité : « Payé depuis » se corrige sur une tranche déjà remise, pour rattacher la sortie à une caisse ou la remettre sur le compte commun ; la trésorerie suit. (Spec 089, PR #778.)

### Modifié

- Trésorerie : une saisie antérieure au solde de départ indique le compte, sa date de départ et qu'elle se modifie dans Réglages. (Spec 089, PR #778.)

## [v1.43.0] - 2026-11-24

### Ajouté

- Billetterie : l’organisateur peut composer un visuel de billet à partir de textes, d’images et de formes dans l’éditeur V2. Les champs dynamiques reprennent les données de l’événement et du participant. Les noms longs s’adaptent à leur zone et un débordement est signalé. Les modèles V1 restent utilisables et peuvent être convertis en brouillon V2. Aperçus fictifs, exports PNG et PDF et QR de contrôle existant. La publication est explicite. (Spec 088, PR #775.)
- Assistant IA connecté : lecture, dépôt d’images et édition du visuel de billet selon les droits de l’organisateur. Le MCP accepte les formats V1 et V2. Les modifications passent par un aperçu puis une confirmation. (PR #775.)

### Modifié

- Billetterie : navigation regroupée par usage, aperçu du billet en tête sur mobile et modales Koinonia pour la publication et le retrait des billets et des sites. (PR #776.)

### Corrigé

- Restauration : les étiquettes s’impriment en A4 portrait avec un saut de page après sept rangées. Les remises en attente de synchronisation se distinguent des remises confirmées. Un refus de synchronisation affiche son motif. (PR #776.)

## [v1.42.0] - 2026-11-22

### Ajouté

- Sites d'événement : **images depuis un assistant IA** (spec 087). Page « Images du site » (`/billetterie/<id>/images`, rôle `site`) pour déposer plusieurs images d'un coup, chacune avec son texte alternatif, et lister les images avec leur identifiant. Nouvel outil de lecture `ticketing_site_upload_link` qui renvoie l'adresse de cette page, et import direct d'un fichier transmis par le client IA (`file`, `openai/fileParams`) dans `upload_ticketing_site_asset`, avec les mêmes contrôles et la même garde réseau.

## [v1.41.0] - 2026-11-22

### Ajouté

- Compta : **demander une pièce** (spec 086). La compta demande une pièce sur une demande financière (message facultatif, relances sans limite, annulation) ; le demandeur est notifié et peut alors déposer une ou plusieurs pièces même si la demande n'est plus « Soumise ». La mention disparaît au dépôt et la compta est prévenue. Repérage par pastille et filtre « Pièce demandée ». Même principe pour le justificatif d'une ligne de la navette, redéposable par son auteur hors du délai de 48 h. Tout est journalisé.

## [v1.40.1] - 2026-11-22

### Corrigé

- Stockage des fichiers : les clés `ACCOUNTING_S3_ACCESS_KEY_ID` / `ACCOUNTING_S3_SECRET_ACCESS_KEY` (nommage de `MEDIA_S3_*`) sont reconnues. Sans cela, S3 était ignoré et les pièces jointes (compta, navette, trésorerie) et les images des sites d'événement étaient écrites dans le dossier de la release, donc introuvables après chaque déploiement. Une erreur de lecture S3 est journalisée, et l'onglet Site comme l'assistant IA signalent une image dont le fichier manque.

## [v1.40.0] - 2026-11-22

### Ajouté

- Formulaires : **accès à la demande** (spec 085). Le Secrétaire et l'administration donnent à un compte l'accès « Formulaires » (bouton « Accès ») : il crée et gère ses propres formulaires sans voir ceux des autres, et peut les partager avec d'autres comptes autorisés (co-gestionnaires : tout sauf supprimer et gérer le partage). Les accès et partages sont notifiés et journalisés ; retirer un accès laisse les formulaires en ligne. Le signal de nouvelles réponses atteint aussi les co-gestionnaires.

## [v1.39.0] - 2026-11-21

### Ajouté

- Billetterie : **site d'événement** (spec 084). Depuis l'onglet « Site », l'organisateur et le nouveau rôle d'événement **Communication** composent un site public aux couleurs de l'événement (thème, pages, blocs, pages automatiques Billetterie, Menus et Infos pratiques, contrôle de lisibilité), le publient sur son adresse, et peuvent le faire piloter par un assistant IA connecté. L'organisateur peut demander un **domaine dédié**, vérifié par DNS puis approuvé par la plateforme.

- `edit_ticketing_site_theme`/`_page`/`_block` : le jeton garde l'opération, réappliquée sur le brouillon courant à la confirmation ; plusieurs aperçus sur des endroits différents restent valides.
- `edit_ticketing_site_batch` : 1 à 50 opérations (`type` theme, page ou block), dans l'ordre, tout ou rien, validation finale unique (schéma et lisibilité).
- `describe_site_blocks` (lecture) : champs, bornes et valeurs permises de chaque bloc, du thème, de la bande, de la page et des fonds, générés depuis les schémas ; les refus listent les clés et `kind` permis. `ticketing_site` renvoie le contenu complet des blocs.
- `ticketing_site_assets` (lecture), `upload_ticketing_site_asset` (`source` : `{ url }` https ou `{ base64, filename? }`, `alt` obligatoire, `name`) et `delete_ticketing_site_asset` (refusée si l'image est utilisée, brouillon ou publié) : variantes WebP 640/1280/2400, SVG rastérisé.
- `publish_ticketing_site` : adresse publique finale et avertissements (sites non activés, `SITE_BASE_DOMAIN` absent, événement en brouillon). Les sites d'événement (outils MCP, onglet Site, sites servis) dépendent d'un drapeau d'instance, coupé par défaut et actif en recette ; l'activation par l'église ne décide que de la diffusion publique. Export et duplication indiquent l'état réel du site de la source (publié le …, ou jamais publié).
- `duplicate_ticketing_event` (`event`, `startsAt`, `title?`, `endsAt?`), `export_ticketing_event` et `import_ticketing_event` (`data` : JSON `koinonia-ticketing-event`) : copie ou transfert en brouillon, sans inscrit, paiement, rôle, affectation ni IBAN. `create_ticketing_event` accepte `location` et `description`, `edit_ticketing_dish` une `position` à la création.
- Site : boutons vers lien https, email, téléphone, ancre, en style plein, contour ou discret ; ancres sur bandes et blocs ; bandeau avec fond et bouton ; bannière avec ligne secondaire et bouton ; cartes (titre, texte, colonnes), pictogrammes (description), questions (titre), galerie ronde ; police Cinzel ; texte alternatif obligatoire des images, `srcset` des variantes.

### Sécurité

- Détection des fichiers SVG déposés sur un site d'événement sans expression régulière vulnérable au backtracking (alerte CodeQL).

## [v1.38.0] - 2026-11-21

### Ajouté

- Assistants IA connectés (spec 083) : **conduire un événement de billetterie**. Selon votre rôle sur l'événement, l'assistant peut créer l'événement, régler ses tarifs, ses places, ses moyens de paiement (l'IBAN se saisit mais n'est jamais relu), ses options et ses plats, composer l'équipe (rôles, postes, affectations), l'ouvrir ou le clôturer, confirmer ou refuser une série de « J'ai payé », enregistrer un encaissement ou un remboursement, annuler une réservation, ajouter des personnes sur place et gérer la remise et la vente à la restauration. Toujours après un aperçu et votre confirmation, sans jamais afficher email ni téléphone des participants, et journalisé « via l'assistant IA ».
- Billetterie : **PayPal** parmi les moyens de paiement d'un événement. L'organisateur renseigne un lien de paiement (paypal.me…) ; le participant voit « Payer avec PayPal » sur sa réservation, le retrouve dans l'email de confirmation et peut le choisir dans « J'ai payé ».
- Assistant (Nia / Koï) et assistants IA connectés : « mes événements de billetterie » et « paiements de billetterie à traiter » pour l'organisation et la trésorerie des événements.
- Mon profil › Assistants IA connectés : procédure ChatGPT à jour (Paramètres › Plugins, ou mode développeur sur l'ancien affichage ; offres Plus et supérieures, sur le web).

### Modifié

- Dépendances mises à jour (SDK AWS S3, lucide-react, recharts, swagger-ui-react) et nettoyage du code (alertes Sonar, doublons factorisés) sans changement de comportement.

### Sécurité

- Dépendance transitive `effect` (Prisma) forcée en 3.22.1 ou plus (GHSA-7589-6fvf-x4pw).

## [v1.37.0] - 2026-11-15

### Ajouté

- Candidatures au service (spec 082) : **entretiens sur rendez-vous**. Dans « Candidatures › Entretiens », l'équipe Vie des STAR propose des créneaux, un par un ou en série (jours, plage horaire, 30 min par défaut), avec la personne qui reçoit et un lieu ou un lien de visio. Après l'envoi de sa fiche, le candidat choisit un créneau libre (un seul candidat par créneau) ou indique qu'aucun ne lui convient ; un lien « mon rendez-vous » lui permet de changer ou d'annuler jusqu'à 24 h avant, et « Retrouver mon rendez-vous » le renvoie à son adresse. Rappel la veille au candidat et à la personne qui le reçoit ; déplacer ou retirer un créneau réservé prévient le candidat. Sans rendez-vous, la fiche est « À planifier » avec sa raison : le PVS est relancé tous les 14 jours (réglable dans « Paramètres ») et les candidats sont invités par email quand de nouveaux créneaux s'ouvrent, au plus une fois par jour. Sur la fiche, le bloc « Entretien » fixe, déplace ou annule le rendez-vous, invite le candidat et, l'heure passée, note l'issue (réalisé, absent, excusé) ; un entretien sans issue est « À compléter » et le PVS est prévenu le lendemain, deux absences d'affilée sont signalées. Une candidature non retenue annule son rendez-vous avec un message neutre.
- Assistant (Nia / Koï) et assistants IA connectés : « mes entretiens », « candidatures à planifier » et « créneaux d'entretien libres » pour l'équipe Vie des STAR, et création de créneaux d'entretien par l'assistant connecté, toujours après un aperçu et votre confirmation.

### Modifié

- Candidatures au service : le bouton « Paramètres » est ouvert à toute l'équipe Vie des STAR et plus visible ; les rappels de fin d'observation sont aussi envoyés au PVS.

## [v1.36.1] - 2026-11-14

### Modifié

- Guide utilisateur : cinq fiches Formulaires (créer et publier, inscriptions à sessions, résultats et participation, répondre à un formulaire, intervenant), et la fiche « Connecter mon assistant IA » décrit les actions confirmées et le brouillon de demande. Documentation technique à jour des modules récents.

## [v1.36.0] - 2026-11-14

### Ajouté

- Formulaires (spec 079, lot 1) : le secrétariat construit lui-même ses formulaires dans « Formulaires » (espace Agenda) — inscription, participation ou sondage — avec 13 types de questions (texte, choix avec places, liste, oui/non, nombre, date, email, téléphone, note, consentement…), des questions qui n'apparaissent que selon une réponse précédente, un aperçu et la duplication d'un formulaire existant. Diffusion par un lien public (sans compte, protégé contre les robots) ou réservée aux comptes de l'église ; ouverture et fin des réponses à des dates choisies, nombre maximal de réponses. Le répondant reçoit un accusé de réception et peut modifier ou annuler sa réponse ; un formulaire public demande toujours l'email (question ajoutée d'office), et « Retrouver ma réponse » renvoie le lien à cette adresse ; une seconde réponse avec la même adresse est refusée et le lien de la première lui est renvoyé par email. Un sondage anonyme n'enregistre aucune identité. Réponses consultables et exportables, nouvelles réponses signalées regroupées, actions journalisées ; au terme de la conservation (12 mois par défaut, 24 au plus), les réponses sont effacées et seuls les totaux restent.
- Formulaires (spec 079, lot 3) : **résultats regroupés** dans un onglet « Résultats » — barres par choix avec effectifs et pourcentages, note moyenne et répartition, total et moyenne d'un nombre, réponses libres listées sans nom, places des ateliers — et une feuille « Résultats » dans l'export ; aucune identité, même pour un sondage nominatif. Une **participation** se rattache à un événement d'église ou de billetterie et apparaît sur la page de l'événement ; « Je viens » et « Nombre d'accompagnants » donnent le total des participants, accompagnants compris.
- Formulaires (spec 079, lot 2) : **inscriptions à sessions** (PCNC). Le secrétariat déclare des sessions d'un ou deux jours et leurs niveaux avec leurs places ; la question « Session et niveau » est ajoutée d'office et les places d'un niveau ne sont jamais dépassées. « Avez-vous suivi le niveau précédent ? » est demandé hors niveau d'entrée, à titre indicatif. **Liste d'attente** activable : quand une place se libère (annulation, refus, places ajoutées), elle est proposée à la première personne en attente, qui l'accepte ou la décline dans le délai choisi (48 h par défaut), sinon elle passe à la suivante. **Intervenants** : le secrétariat désigne des formateurs, chacun sur tout le formulaire ou certaines sessions et certains niveaux ; ils voient les inscrits de leur périmètre (sans adresse) et font l'appel sur une **feuille de présence** matin / après-midi, à plusieurs en même temps, sans exporter ni modifier ; leur accès s'éteint à la clôture, le lendemain de la dernière session. Présences, session et niveau figurent dans l'export.
- Connecter son assistant IA à Koinonia (spec 081, serveur MCP, lecture seule). Chacun peut ajouter Koinonia comme connecteur dans son assistant (Claude, ChatGPT, Claude Code) à partir de l'adresse donnée dans « Mon profil › Assistants IA connectés » : l'assistant renvoie vers Koinonia, la personne se connecte comme d'habitude, choisit l'église et autorise — sans code ni clé à copier. L'assistant lit alors uniquement ce que le compte voit déjà dans l'application (planning et services, événements, demandes, files à traiter, comptes rendus, cultes publiés, guide), sans rien pouvoir modifier ; jamais le suivi pastoral, les coordonnées bancaires ni les coordonnées d'autrui. Chaque connexion se révoque d'un clic, expire après 90 jours sans usage, et chaque appel est journalisé sans son contenu. La fonction est coupée par défaut : le Super Admin l'active pour l'instance (« Administration › Assistants IA »), puis l'Admin de chaque église dans les paramètres de l'église, où il voit les comptes connectés et peut révoquer leur accès.
- Assistant IA connecté (spec 081, lot 3) : le **compte rendu se remplit entièrement** par l'assistant, comme sur l'écran de saisie. Il commence par lire la grille du compte rendu (sections et chiffres attendus), propose d'office une section par département de l'événement, et permet d'ajouter un département ou une section libre (Offrandes, Prière…), de renommer ou supprimer une section. Il saisit les statistiques de l'Accueil, de la Sainte-Cène, de l'Intégration et de la Navette quand l'événement les active, en gardant les chiffres non dictés et en montrant les totaux. Un chiffre qui n'existe pas sur l'écran est refusé avec la liste des chiffres attendus.
- Assistant IA connecté (spec 081, lot 3) : après avoir rempli le planning, un responsable peut faire **attribuer les tâches du département** (console, micros, accueil…) aux STAR en service pour un événement. L'assistant liste les tâches et leurs STAR déjà affectés, montre un aperçu avant → après, et nomme tout STAR qui n'est pas en service.
- Assistant IA connecté (spec 081, lot 3c) : le Secrétariat et les Admins peuvent faire **créer des événements** par leur assistant, jusqu'à 12 d'un coup (« tous les dimanches de décembre à 10 h, avec Louange et Accueil »), avec les doublons signalés ; les rôles qui réservent des salles voient les **salles libres** sur un créneau et peuvent en **réserver** une. Toujours un aperçu puis votre confirmation.
- Assistant IA connecté (spec 081, lot 3b) : un responsable peut, par son assistant, **déclarer une absence** ou **répondre à une demande de disponibilité pour un STAR de son périmètre** (la grille indique, comme aujourd'hui, une réponse saisie par un tiers), et le Secrétariat, les Reporters et les Admins peuvent **remplir le compte rendu** d'un culte (orateur, message, chiffres et remarques par département, observations, décisions ; les rubriques non dictées restent inchangées). Toujours un aperçu puis votre confirmation ; un compte rendu modifié entre-temps n'est pas écrasé.
- Assistant IA connecté (spec 081, lot 3a) : pour les responsables de département et Ministres qui ont coché la case des actions, l'assistant peut **remplir le planning** d'un département (il propose les STAR d'après la grille : disponibilités, absences, service ailleurs le même jour, nombre de services sur 60 jours, et demande l'effectif et les compétences voulus), **recopier un planning**, **relancer les sans-réponse** et **publier les consignes**. Toujours un aperçu puis votre confirmation, dans votre périmètre ; si la grille, une absence ou la consigne change entre-temps, rien n'est fait.
- Assistant IA connecté (spec 081, lot 2) : sur l'écran d'autorisation, une case (décochée par défaut) permet à l'assistant de **déclarer une absence** et de **répondre à une demande de disponibilité** pour sa propre fiche STAR. Chaque action se fait en deux temps : l'assistant montre un résumé (services quittés, responsables prévenus) et n'enregistre qu'après votre accord, dans les 5 minutes ; elle est journalisée « via l'assistant IA ». « Mon profil » indique pour chaque connexion « lecture seule » ou « lecture et actions confirmées ». L'assistant peut aussi préparer une annonce, une demande de visuel ou une demande d'ajout d'événement : il renvoie un lien vers le formulaire « Nouvelle demande » déjà rempli, que vous relisez et envoyez vous-même.
- Assistant IA connecté (spec 081, retours de recette) : nouvel outil « compte rendu » (orateur, message, statistiques et remarques par département, observations, décisions — pour qui voit les comptes rendus) ; les listes ne s'arrêtent plus à 8 lignes (50 par appel, suite à la demande, total toujours donné) ; un orateur ou un titre vide est annoncé « non renseigné » ; libellés sans espaces parasites et type d'événement en clair (« Prière », jamais « PRIERE ») ; lien direct vers chaque compte rendu (récents et manquants) ; les instructions rappellent que tous les outils sont en lecture seule.

### Ajouté

- Galerie médias (spec 080). Dans « Communication & Production », une carte « Galerie » rassemble toutes les photos approuvées et tous les visuels validés de l'église, quel que soit l'événement ou le projet, regroupés par mois et chargés au fil du défilement. Filtres par type (photos, visuels), période, événement ou projet, recherche par nom, tri du plus récent au plus ancien ou l'inverse ; les filtres restent dans l'adresse, qu'on peut partager. Une visionneuse plein écran permet de passer d'un média à l'autre (au doigt ou au clavier), de télécharger l'original et de rejoindre l'événement ou le projet. « Sélectionner » télécharge jusqu'à 200 médias en une archive, ou crée un lien de partage limité aux médias choisis. La galerie est ouverte aux équipes Photos, Production Média et Communication, à leur Ministre et à l'administration ; l'Admin ou le Ministre peut aussi l'ouvrir à une personne précise (« Accès »), en lecture et téléchargement, avec une date de fin facultative — la personne est prévenue, et chaque ajout ou retrait est journalisé.

## [v1.35.0] - 2026-11-09

### Ajouté

- Justificatifs après la remise des fonds (spec 078). Quand la dernière tranche d'une avance de budget — ou d'une note de frais payée sans pièce — est remise, la demande attend les factures : le demandeur les dépose avec le montant dépensé dans le bloc « Justificatifs », et voit aussitôt le reliquat à rendre ou le dépassement. La compta accepte, renvoie avec un motif ou dispense (facture perdue, avec le montant retenu), puis confirme la restitution du reliquat, « Rendu sur » une caisse de la trésorerie (l'entrée s'y ajoute seule) ou le compte commun. Un dépassement se règle par « Demander le complément », une note de frais préremplie et déjà justifiée. Relances 7 jours après la remise puis chaque semaine (délais réglables par la compta) ; dès la 3e, les responsables du département et le Ministre sont prévenus. Une avance récurrente se justifie par mois. Jamais de relance pour la Navette. Pour les demandes payées avant la mise en service, la compta réclame les justificatifs quand elle le décide : sur la demande, ou d'un coup depuis le filtre « Arriéré » de la liste ; le demandeur est alors prévenu et relancé comme après une remise. La liste de la compta gagne un compteur et un filtre « À justifier », et des pastilles sur chaque demande concernée. Les statistiques ajoutent le « Suivi de l'argent versé » : chaque euro versé est rangé dans une seule case (justifié, rendu, à rendre, à justifier, Navette, avant le suivi), les cases s'additionnent exactement au montant versé, globalement et par département avec un taux de justification, et chaque montant ouvre la liste de ses demandes.

### Modifié

- Partage sur WhatsApp en un geste : le récapitulatif des offres d'emploi, le compte rendu d'un événement et l'adresse d'inscription d'un événement de billetterie (avec un court message d'invitation : titre, date, lieu) ont un bouton « WhatsApp » qui ouvre WhatsApp avec le message prêt à envoyer — on choisit le groupe ou la personne. Une icône à côté le copie, pour un autre usage.
- Mises à jour mineures : Next.js 16.4.5, icônes (lucide-react 1.68), exports en image (html2canvas-pro 2.6.1).

### Corrigé

- Assistant : sur téléphone, l'en-tête du panneau reste visible quand le clavier s'ouvre pour écrire une question (il sortait de l'écran sur iPhone).

## [v1.34.0] - 2026-11-06

### Ajouté

- Billetterie plus simple à préparer (spec 074). Les options ont leur propre onglet « Options » : chaque option est une carte (prix, réservés, groupe) avec ses plats juste dessous, que l'organisateur ajoute, modifie, ferme ou supprime sans quitter l'écran ; la fenêtre d'une option présente le type et la portée par des exemples (« Menu à choisir », « Case à cocher », « Quantité ») et garde les plats modifiables après la création. L'Aperçu affiche une liste « Prêt à ouvrir ? » (tarifs, places, moyen de paiement, plats des menus, puis conseils) et un bouton « Ouvrir les inscriptions », ensuite « Fermer » ou « Rouvrir ». Les paramètres se replient par bloc, l'essentiel ouvert. Dans l'écran Restauration, le menu devient une liste compacte d'un plat par ligne, modifié au toucher.
- Billetterie : planning de l'équipe d'un événement (spec 074). Dans l'onglet Équipe, les affectations s'affichent par poste, avec le nombre de personnes et leurs horaires ; on renomme un poste, on change le poste ou les horaires d'une affectation sans la recréer (la personne est prévenue), et on retrouve les gens à affecter par département et par nom.
- Billetterie : groupes d'options au choix unique (spec 074). L'organisateur range des options dans un même groupe, par exemple « Repas » (repas adulte, repas enfant, plateau du chef) : l'inscrit n'en prend qu'une, ou aucune, par participant ou pour la réservation, présentées en boutons radio sur le formulaire d'inscription et dans « Ma réservation ». Chaque option garde son prix, son stock et ses règles de remboursement. Pour un menu, le premier plat disponible est présélectionné.
- Assistant de prise en main (spec 075), avec deux personnages au choix, Nia (par défaut) et Koï, choisis dans « Mon profil ». Le personnage, dans une bulle en bas à droite de chaque écran (au-dessus de la barre du bas sur téléphone, réductible d'un « × »), répond aux questions posées avec ses mots, fautes et mots familiers compris (« je suis pas dispo dimanche », « je sers quand ? ») : une réponse écrite selon le rôle et un bouton qui ouvre le bon écran, ou les informations de la personne (prochain service, services du mois, indisponibilités, remplaçant, demandes en cours, réservations, notes de frais ; pour les responsables, qui sert ou qui est indisponible dimanche, services à remplacer, absences de l'équipe ; pour la compta, demandes à valider, paiements en attente, soldes de la trésorerie et de la navette), jamais plus que ce que ses écrans lui montrent. Un STAR qui demande une information réservée apprend qui peut le faire, sans aucune donnée ; une question hors sujet reçoit un refus poli. La compréhension par le sens tourne sur le serveur, sans aucun service externe : aucune question ne quitte Koinonia, et sans le modèle l'assistant continue par mots-clés. Le personnage dit bonjour, réfléchit, se réjouit d'un « Utile » ou s'excuse, et reste immobile si l'appareil demande moins d'animations. Rien n'est conservé à la fermeture : seulement des compteurs, les avis et, sans nom, les questions restées sans réponse. Le Super Admin active l'assistant (désactivé à la mise en service), suit son usage et traite ces questions dans « Assistant » : répondre, rattacher à une fiche, classer hors sujet ; il corrige, masque ou complète la base fournie, et une mise à jour de Koinonia ne l'efface pas. Un résumé hebdomadaire le prévient s'il reste des questions. L'Admin d'une église peut le couper pour son église : la bulle disparaît, le guide reste dans le menu du compte.
- Trésorerie de l'église (spec 076), sous « Comptabilité », réservée au Comptable, à l'Admin et au Super Admin. La compta tient l'argent que l'église détient elle-même — caisse, coffre, compte en ligne — avec un solde de départ par compte, puis chaque entrée et chaque sortie : le registre montre le solde après chaque ligne et, pour n'importe quelle période, l'ouverture, les entrées, les sorties et la clôture. Après le culte, « Collecte » enregistre en une fois les dîmes, offrandes et offrandes spéciales (avec leur objet) : le total des espèces par catégorie et les chèques un par un, comptés par deux personnes. « Remise » inscrit le dépôt au compte commun avec son bordereau ; les chèques cochés quittent la caisse, et l'on sait toujours lesquels y restent. Les transferts entre comptes ne sont ni des recettes ni des dépenses. Les paiements de notes de frais et d'avances, et les abondements de la navette, payés depuis une caisse (« Payé depuis », « Remis depuis ») s'ajoutent tout seuls au registre et ne se modifient qu'à leur origine. Catégories modifiables, doublons signalés, caisse négative signalée, historique de chaque correction. Un mois vérifié se clôture et ne se modifie plus ; seul un Admin le rouvre, avec un motif. Budget annuel par catégorie (repris de l'année précédente, budget ou réalisé) comparé au réalisé, avec les dépassements signalés ; rapports par catégorie, objet, moyen et mois ; export Excel avec les justificatifs. Le compte bancaire commun n'est pas suivi.
- Billetterie des événements (spec 074), dans Agenda › « Billetterie ». L'Admin ou la Secrétaire crée un événement ouvert au public (Nuit de la traversée, concert, soirée…) et confie sa conduite à une équipe, avec des rôles propres à l'événement (organisateur, trésorier, accueil, restauration, observateur) donnés à n'importe quel compte de l'église, STAR compris. L'organisateur règle la jauge et les places ouvertes, les tarifs par tranche d'âge, les options (repas au menu, t-shirt…), les questions, les moyens de paiement (Wero, Revolut, virement sur un IBAN propre à l'événement — jamais celui de l'église —, espèces, chèque) et les règles de paiement, d'annulation et de mineurs. Chacun s'inscrit sans compte depuis le lien public, reçoit aussitôt un billet nominatif par participant et un lien personnel pour payer (« J'ai payé »), modifier ses options, ajouter un participant, corriger un nom ou annuler ; « Retrouver ma réservation » renvoie ce lien par email. Le trésorier confirme ou refuse les paiements déclarés, encaisse et rembourse élément par élément ; une relance part avant la date limite des options, puis les options non réglées sont libérées. L'écran « Contrôle » scanne billets, codes de groupe et badges, compte les présents (équipe à part) avec une alerte à 90 % et 100 % de la jauge, et fonctionne sans réseau ; l'équipe de l'événement (postes, créneaux, badges) apparaît dans « Mon planning ». L'écran « Restauration » permet à Agapé de composer le menu, distribuer les repas en scannant billet ou étiquette, encaisser, vendre sur place, suivre le stock et imprimer les étiquettes de préparation. Exports Excel des participants, règlements, remboursements, options et du registre des entrées ; les données nominatives sont effacées après la durée de conservation choisie.
- Navette : suivi du budget (spec 073), sous « Comptabilité ». La comptabilité saisit le solde de départ et les abondements remis au fil de l'eau ; l'équipe navette déclare chaque dépense (carburant, frais kilométriques, location, caution, péage, nettoyage…) avec son justificatif, en photo prise au téléphone ou en document (scan, PDF). Pas de validation : la dépense compte aussitôt et la comptabilité est prévenue. Le relevé montre le solde après chaque ligne ; pour n'importe quelle période, on lit les entrées, les sorties et le solde. L'auteur corrige ou supprime sa ligne pendant 48 heures, la comptabilité à tout moment, et tout est conservé dans l'historique. Les locations regroupent leurs dépenses et les cautions non restituées restent en vue ; une alerte prévient quand le solde passe sous un seuil ; l'export livre le relevé et ses justificatifs. Une dépense payée de sa poche se rembourse depuis la ligne par une note de frais (même pour un STAR) ; les avances de budget versées à la Navette s'ajoutent toutes seules au registre, et les notes de frais de la Navette faites à part s'y ajoutent d'un geste. Accès : comptabilité, et membres d'un département de fonction « Navette ».
- Candidatures au service (spec 077), d'après le formulaire proposé par le Pôle Vie des STAR. Une personne qui veut servir remplit sa fiche en ligne à l'adresse `/servir/<église>` (identité et photo, coordonnées, parcours spirituel, formations PCNC, service, disponibilité), avec son consentement et la durée de conservation affichés. Le Pôle Vie des STAR (département de fonction « Vie des STAR ») et l'Admin la reçoivent dans « Candidatures », la consultent, la téléchargent en PDF, la rattachent si besoin à une fiche STAR existante, puis l'orientent vers un ou plusieurs départements ou ne la retiennent pas. Les responsables et le Ministre de chaque département voient alors la fiche, accueillent la personne — elle devient STAR du département pour une période d'observation de 3 mois par défaut — puis la confirment ou la renvoient au PVS avec un motif. Une observation terminée sans décision est relancée chaque semaine. Les notifications ne contiennent qu'un lien, et l'adresse email du PVS reçoit une copie des nouvelles candidatures et des renvois. Une candidature non retenue est effacée après 12 mois (réglable), et une candidature jamais traitée aussi, avec un avertissement un mois avant. Le STAR accueilli relit sa fiche dans « Mon profil », et la liste des STAR signale les personnes « En observation ». Chaque consultation et téléchargement de fiche est inscrit dans l'historique.

## [v1.33.0] - 2026-10-27

### Ajouté

- Logo de l'église dans l'interface (spec 072). Dans « Paramètres de l'église », l'Admin dépose le logo de son église (PNG, JPEG ou WebP, 2 Mo au plus) : il remplace les plumes ICC dans la barre latérale et la barre du haut, pour tous ceux qui travaillent dans cette église. Une version pour fond sombre, facultative, s'affiche en thème sombre. Les aperçus montrent le rendu sur fond clair et sombre ; déposer, remplacer ou retirer un logo est inscrit dans l'historique de l'église, et « Retirer » remet les plumes ICC.
- Messages système (spec 071). Dans Administration › « Messages système », l'Admin et la Secrétaire publient un message pour leur église (le Super Admin aussi pour toute l'instance) : maintenance, nouveautés, consigne. Le public se choisit par rôles, ministères ou départements (membres et responsables, ou responsables seulement), avec le nombre de personnes visées avant de publier. Le message s'affiche dans un bandeau en haut de Koinonia pendant la période choisie (publication immédiate ou programmée, fin obligatoire) et arrive dans la cloche, par email et sur l'appareil selon les préférences « Messages de l'administration ». Un message Urgent ne se ferme pas et part par email même si la personne a coupé ces messages. La croix ferme un message sur tous les appareils ; l'auteur suit le nombre de personnes visées, de vues et de fermetures, et peut corriger ou retirer le message à tout moment.
- Installer Koinonia sur son appareil (spec 070). La page « Installer l'application » reconnaît le téléphone ou l'ordinateur et n'affiche que ses étapes : 3 étapes illustrées sur iPhone et iPad, un bouton qui installe en un appui sur Android et sur ordinateur (Chrome, Edge), et une consigne claire quand le lien est ouvert depuis WhatsApp ou un navigateur qui ne permet pas l'installation. Elle s'ouvre sans être connecté, se partage sur WhatsApp et propose un QR code sur ordinateur. Une carte sur l'Accueil invite à installer l'application (« Plus tard » la masque 30 jours), et une ligne « Installer l'application » apparaît dans le menu du compte tant que Koinonia n'est pas installée sur l'appareil.
- Icône de l'application réglable depuis Koinonia (spec 069), dans Administration › « Icône de l'application », réservé au Super Admin. On dépose une image carrée PNG, JPEG ou WebP (512 px au moins, 5 Mo au plus) et on vérifie l'aperçu iPhone, Android, onglet et notification avant d'enregistrer ; les coins clairs ou transparents sont remplis d'une couleur de fond proposée d'après l'image et modifiable. Une silhouette blanche peut être déposée pour les notifications Android, sinon une cloche s'affiche. La nouvelle icône vaut pour toutes les églises de l'instance, survit aux mises à jour de Koinonia et peut être retirée pour revenir à l'icône livrée ; chaque changement figure dans l'historique de l'écran. Sur iPhone, une application déjà installée garde l'ancienne icône jusqu'à sa réinstallation : l'écran propose un message à envoyer aux utilisateurs.
- Notifications natives sur le téléphone et l'ordinateur (spec 068). Dans « Mes notifications », chacun active les notifications sur son appareil (sur iPhone, après avoir installé Koinonia sur l'écran d'accueil) et choisit domaine par domaine ce qu'il reçoit par email et sur ses appareils, avec un interrupteur général pour chaque canal. Un bandeau reprend le titre et le message de la cloche et ouvre directement le bon écran ; rien n'est perdu si l'appareil est éteint, la notification restant dans l'application. Se déconnecter arrête les notifications du compte sur l'appareil. Koinonia a une nouvelle icône (K aux couleurs de Koinonia et signature ICC), nette sur l'écran d'accueil, dans l'onglet du navigateur et dans les notifications ; sur iPhone, une application déjà installée garde l'ancienne icône jusqu'à sa réinstallation. Les notifications de suivi pastoral n'affichent plus l'objet d'une demande ni le motif d'une remise, consultables dans la demande.
- Message WhatsApp « Dîmes / Offrandes » généré depuis la page de dons (« Page de dons » › « Message WhatsApp ») : coordonnées du virement, motif à préciser avec un exemple, lien de don en ligne, consigne pour les chèques et espèces, lien vers la page publique et signature. Il reprend la version enregistrée de la page, reste modifiable avant d'être copié ou ouvert dans WhatsApp, et la signature est retenue sur l'appareil.
- Nom et logo de l'église sur la page « Donner » et sur la slide (spec 066). Le nom s'affiche ou se masque, en taille Petit (rendu actuel), Moyen ou Grand, réglé séparément pour la page et pour la slide. Un logo pour fond sombre (PNG, JPEG ou WebP, 2 Mo au plus) se dépose dans « Page de dons » et s'affiche sur chaque support selon son propre interrupteur ; le déposer, le remplacer ou le retirer est journalisé et prévient la comptabilité. Sur la slide, le titre est un peu plus petit et la ligne « Scanne le code ou tape l'adresse » disparaît : le QR code garde toute sa taille, même avec un logo, un grand nom et une adresse longue.
- Paramétrage de la page de dons réorganisé (spec 067) : l'état de publication (« Publiée » / « Non publiée ») est visible en tête d'écran ; un onglet par support, « Page publique » et « Slide de projection », regroupe ses réglages et montre son aperçu — la slide se prévisualise en direct, telle qu'elle sera projetée. Les modifications non enregistrées sont signalées, et quitter l'écran sans les enregistrer demande confirmation.

### Corrigé

- Page de dons et slide : chèques et espèces sont clairement à mettre dans l'enveloppe remise par l'équipe d'accueil, avec l'ordre des chèques. La consigne proposée par défaut ne répète plus cette mention.
- Paramétrage de la page de dons : sur mobile, le bouton « Enregistrer » n'est plus caché par la barre du bas ; une section activée mais incomplète (sans lien, sans IBAN…) dit ce qui lui manque au lieu de disparaître de l'aperçu sans explication ; « Afficher le logo » apparaît éteint tant qu'aucun logo n'est déposé ; la slide indisponible explique pourquoi en clair, et l'alerte d'adresse comptable manquante mène aux paramètres de l'église (ou invite à s'adresser à un Admin).
- Sur la slide de dons, une adresse longue pouvait être coupée sans que rien ne le signale : elle reste désormais toujours lisible entière, sur deux lignes au besoin, en réduisant sa taille avant celle du QR code.

### Sécurité

- Next.js passe de 16.4.0 à 16.4.3, qui corrige trois failles critiques publiées : exécution de code à distance sans authentification via l'optimisation d'images (fichiers SVG) et via les fonctions `use cache`, et déni de service via les Server Actions (GHSA-2464-fhr4-w9xw, GHSA-673q-mjm6-r5xr, GHSA-p3m5-59mp-jv5r).
- DOMPurify passe en 3.4.17 (contournements du nettoyage HTML, GHSA-cg2g-xh64-v4q7, GHSA-mrv2-3pqr-j5jr, GHSA-c6gr-qvv4-5v3f) et fast-uri en 3.1.9.
- Zod passe de la version 3 à la version 4 (saturation de la mémoire à la validation de très grandes collections, GHSA-mrhx-c7xc-m3w5), avec zod-to-openapi 9. Les réponses d'erreur de validation gardent leur format ; les règles entre champs s'affichent désormais en même temps que les autres erreurs du formulaire.

## [v1.32.0] - 2026-10-18

### Ajouté

- Page de dons publique et slide de projection, paramétrables par église (spec 065). Chaque église publie une page « Donner » sans connexion (`/donner/<adresse de l'église>`) : don en ligne, virement avec IBAN et libellé copiables en un geste, chèques et espèces dans l'enveloppe remise par l'accueil, reçu fiscal, verset de bas de page (« non à regret ni par contrainte », modifiable). Le paramétrage (« Page de dons », réservé à Admin, Secrétaire et Comptable) montre un aperçu en direct, vérifie l'IBAN et alerte la comptabilité (à défaut les Admins) de tout changement de coordonnées de paiement ou de la désactivation de la page. La slide « Dîmes & Offrandes », aux couleurs sombres de Koinonia, porte un QR code vers la page (ou vers l'adresse courte facultative, alors seule écrite sous le code) ; elle se télécharge en PNG 1920 × 1080 ou s'affiche en plein écran, et tout y est ajusté pour ne jamais déborder.

## [v1.31.1] - 2026-10-18

### Sécurité

- Rattacher un STAR à un département de fonction Secrétariat, ou lier un compte à une fiche qui y appartient, est désormais réservé à l'administration de l'église (Admin, Super Admin), comme la nomination d'un Secrétaire : ce rattachement donne les droits de Secrétaire. Un responsable de département ou un Ministre ne peut plus le faire, ni modifier l'email d'une fiche rattachée au Secrétariat. La création d'une fiche vérifie aussi que ses départements supplémentaires sont dans le périmètre de l'appelant.
- La duplication d'un planning respecte le périmètre du responsable (seuls ses départements sont copiés) et la date limite de planification de l'événement cible.
- Les liens de validation de médias ne sont plus listés qu'à ceux qui peuvent valider les médias concernés.
- La couverture audio (par défaut ou d'un culte) ne peut désigner qu'une image téléversée pour l'église.
- Périmètres resserrés : la liste des suivis de nouveaux convertis suit la même règle que leur détail, les statistiques d'intégration par famille restent limitées aux familles du berger, et les offres retirées ne sont visibles que de leur auteur et des modérateurs.

## [v1.31.0] - 2026-10-11

### Ajouté

- Espace Offres refondu : un seul nom (« Offres », comme dans le menu) et deux onglets, « Opportunités » (emplois, stages, alternances, missions freelance) et « Profils disponibles » (personnes en recherche, freelances), au lieu de trois onglets dont l'un mêlait missions et personnes. Le type devient un filtre en pastilles ; recherche sans accents sur le métier, l'entreprise, la ville et la description ; « Mes publications » montre ses annonces quel que soit leur état ; la modération filtre par état (Actives, Retirées, Toutes). Un bouton « Publier » unique propose les quatre sortes d'annonces (feuille du bas sur mobile). Cartes compactes sans bouton imbriqué : échéance relative (signalée sous 7 jours), budget ou tarif freelance, point « Nouveau » pour les opportunités parues depuis la dernière visite. Le détail et les actions (postuler, modifier, pourvue / a trouvé / indisponible, retirer, republier, supprimer) s'ouvrent dans un panneau, à droite sur grand écran, en feuille du bas sur mobile ; les liens directs partagés sur WhatsApp mènent toujours à la page de la publication, et une publication disparue affiche « Cette publication n'est plus disponible » au lieu d'une erreur. Un filtre sans résultat affiche « Aucun résultat pour ces filtres » avec « Effacer les filtres ». « Copier pour WhatsApp » inclut les missions et suit pastilles et recherche. La pastille du menu « Offres » compte désormais aussi les nouvelles missions freelance. Plus aucune fenêtre d'alerte du navigateur (spec 064, #678).

- Traitement des demandes refondu sur les trois guichets : Secrétariat (« Traitement des demandes »), Réseaux sociaux et Visuels › Demandes. Trois onglets À traiter, En cours, Traitées, avec compteurs ; une demande mise en cours reste visible dans « En cours » au lieu de disparaître dans l'historique. La file est triée par échéance (prochain culte visé, date de l'événement, date limite de planification ou du visuel) et regroupée en En retard, Cette semaine, Plus tard, Sans échéance, avec le délai relatif sur chaque ligne. Liste compacte et panneau de détail (à droite sur grand écran, feuille du bas sur mobile) : texte complet, résumé des données, avant/après d'une modification d'événement, suites demandées, une seule action principale. Refuser ou annuler demande un motif saisi dans l'écran ; le demandeur est prévenu d'une annulation, motif compris (nouvelle notification « Demande annulée »). Les mises en cours, prises en charge et « diffusée / publiée / livrée » se défont avec « Annuler » dans le message de confirmation. Recherche et filtres par type ; « Traitées » montre les 30 derniers jours, « Voir plus » charge les 30 suivantes et la recherche couvre tout l'historique. Une demande modifiée entre-temps par quelqu'un d'autre n'est plus écrasée : l'écran se recharge. Plus aucune fenêtre d'alerte du navigateur (spec 063, #677).

- Désistement depuis une période d'indisponibilité : une période (« Pas disponible du … au … » sur l'écran Disponibilités, ou déclaration depuis l'écran des indisponibilités), déclarée par le STAR ou pour lui par un responsable, retire le STAR de chaque service planifié qu'elle couvre avant la date limite de planification, après un avertissement listant ces services. Chaque service donne un désistement distinct avec les mêmes effets que « Je ne peux plus » : service « À remplacer », responsable prévenu avec les remplaçants possibles, relance 48 h avant, annulation possible par le STAR. L'alerte de conflit ne concerne plus que les services couverts après leur date limite ; « Absence déclarée » est toujours envoyée. Annuler ou raccourcir la période annule ses désistements encore en attente qui ne sont plus couverts ; la prolonger désiste les nouveaux services. Un service déjà pourvu ou que le responsable a choisi de ne pas remplacer reste en l'état, et le STAR en est informé, comme lorsqu'une période est déclarée pour lui. Le STAR retrouve ses périodes à venir sur l'écran Disponibilités (« Mes périodes d'indisponibilité ») pour les modifier ou les annuler lui-même, sans passer par son responsable. Les relais de responsabilité d'une absence restent inchangés (spec 062, #673).

- « Je ne peux plus » : depuis « Mon planning », un STAR planifié se retire d'un service avant la date limite de planification, avec un message facultatif. Le responsable du département (à défaut le ministre) est prévenu tout de suite, avec le nombre de remplaçants possibles : membres du département disponibles ou « si besoin » pour l'événement, et libres ce jour-là. Depuis la notification, il choisit un remplaçant, placé avec le même statut, ou décide de ne pas remplacer ; le STAR désisté est informé dans les deux cas. Le service apparaît aussi « À remplacer » dans la grille, où placer quelqu'un le pourvoit, même après la date limite et jusqu'au début de l'événement. Tant que personne n'a été choisi, le STAR peut annuler son désistement. Une relance unique part 48 h avant l'événement si le service est toujours à remplacer. Répondre « Pas disponible » sur l'écran Disponibilités pour un service où l'on est planifié a le même effet, après avertissement. Passé la date limite, le STAR voit les coordonnées de son responsable à joindre (spec 061, #612).
- « Mon planning » affiche aussi les services où l'on est planifié comme remplaçant.
- Documentation de l'API générée depuis le code : chaque route déclare son contrat (accès, paramètres, corps validé, réponse, règles métier) à côté de son code, d'où est produite une spécification OpenAPI (`docs/openapi.json`, `npm run openapi`), consultable par le Super Admin dans Administration › Plateforme › API (Swagger UI). Un test bloque toute route sans contrat ou une spécification pas à jour ; `docs/api.md` devient un guide des conventions communes (ADR-0023).

### Corrigé

- Intégration : un berger ou co-berger, limité à ses familles, ne voit plus et ne peut plus traiter une demande d'accueil encore sans famille (elle relève de l'équipe intégration, comme dans la liste), ni son historique. Il ne peut plus non plus affecter ou retirer des bergers, ni lister ceux de l'église : il pouvait jusqu'ici s'affecter lui-même à d'autres familles et élargir ainsi son propre accès. La gestion des bergers est réservée à l'accès complet (Admin, Secrétaire, équipes Intégration et MSDP).
- Offres : la modération suit la permission `jobs:manage` de la matrice des rôles au lieu d'une liste de rôles écrite en dur (même résultat aujourd'hui : Super Admin, Admin, Secrétaire).
- Accueil (familles de service) : la modification d'une famille valide désormais son contenu ; une valeur invalide est refusée au lieu de provoquer une erreur serveur.
- Offres : l'auteur d'une recherche d'emploi, d'une mission ou d'un profil freelance retiré par la modération ne peut plus le remettre en ligne lui-même ; seule la modération le peut (spec 064).
- Navigation : l'entrée « Trame des annonces » n'apparaît plus pour les personnes qui ne peuvent pas la lire (STAR hors département de modération, Reporter) ; elle menait à une erreur d'accès. Le menu applique désormais la même règle que la page (#676).
- Trame des annonces : le dépôt et le retrait sont réservés à l'administration et au
  Secrétariat (rôle Secrétaire et membres du département Secrétariat). La lecture et le
  téléchargement s'ouvrent à tous les Ministres, en plus des responsables de département et de
  la Modération ; la Coordination générale perd son accès dédié (spec 040, révision du
  2026-10-10).

### Amélioré

- Accessibilité : chaque champ de formulaire est relié à son libellé et les groupes de cases ou de choix ont un intitulé, lu par les lecteurs d'écran ; Échap ferme désormais les fenêtres et visionneuses qui ne se fermaient qu'à la souris (confirmations, visionneuses publiques, feuille de refus du validateur, zoom du guide) ; zones de dépôt, cartes de fichier et de photo utilisables au clavier, avec un anneau de focus ; une ligne du constructeur de collection se coche d'un clic n'importe où.
- Erreurs auparavant silencieuses désormais signalées : retrait d'un rôle de responsable, liste des sauvegardes, copie dans le presse-papiers, rafraîchissements média, statistiques comptables, accueil, salles. Un zip de partage interrompu est fermé proprement.
- Formulaires de l'espace Offres alignés sur le reste de l'application (libellés, contrôles de 44 px, texte en 16 px : plus de zoom au focus sur iOS).
- Vue planning hebdomadaire : un message s'affiche si le navigateur bloque la fenêtre de copie, comme sur la vue mensuelle. Statistiques du suivi pastoral : « Aucune donnée » au lieu de barres à zéro.
- Guide utilisateur : les accès affichés pour chaque fonctionnalité correspondent de nouveau aux permissions réelles des rôles, et les écrans manquants y sont décrits.

### Sécurité

- Next.js 16.4.0, qui inclut les correctifs des avis de sécurité visant Next.js 16.0.0 à 16.3.7 (passage par 16.3.8).
- `source-map-js` 1.2.2 (GHSA-68fv-2mgg-jv7q).
- Pièces jointes comptables : la partie aléatoire de leur clé de stockage vient d'un générateur cryptographique. Cache local des rendus média nommé par SHA-256 au lieu de SHA-1 (il se reconstitue au premier accès).

### Dépendances

- AWS SDK S3 3.1147, lucide-react 1.52, pino 10.4, html2canvas-pro 2.5.2, eslint-config-next 16.4 (nouvelles règles react-hooks appliquées).

### Technique

- Analyse SonarCloud intégrée à la CI (couverture, Quality Gate progressif), avec des workflows pour exporter l'analyse et accepter en lot les faux positifs relus ; correction des alertes du premier scan (fiabilité, maintenabilité, complexité cognitive, duplication), par lots (#539).
- Workflow « Release » : tag et GitHub Release à la demande depuis `main`, notes reprises du CHANGELOG.
- CI : paquets ffmpeg mis en cache.

### Documentation

- Schéma de base de données (30 tables et 31 enums ajoutés), authentification et permissions, fiches de processus, environnement de développement et procédure des captures du guide alignés sur le code.

## [v1.30.0] - 2026-10-04

### Ajouté

- Départements sans STAR planifié rendus visibles à qui peut les planifier : dans le « Planning des STAR », un bandeau d'alerte avec un lien vers la grille de chaque département concerné (« Planifier », ou « Voir » pour qui n'a la grille qu'en lecture), une carte « Personne en service » à sa place (cartes rangées par ministère) et « N départements sans STAR planifié » dans l'en-tête, conservé dans l'image et le PDF partagés ; dans l'agenda de l'église et sur l'accueil, un repère « N dép. sans STAR » sur les événements à venir concernés. Un STAR ne voit qu'une carte neutre « Pas de STAR planifié », comme l'export partagé et l'impression (hors nombre dans l'en-tête).

### Modifié

- Un Admin d'église administre désormais son église : « Paramètres de l'église » (emails du secrétariat et de la comptabilité, couleur, responsable pastoral), historique des modifications, et nomination ou retrait des Admins et Secrétaires de son église. Le nom, l'adresse publique et le superviseur de l'église, la création ou la suppression d'églises et le rôle Super Admin restent réservés au Super Admin.

### Corrigé

- Un Admin d'église gère les profils pastoraux de son église ; jusque-là, seul un Super Admin le pouvait.

## [v1.29.0] - 2026-10-04

### Ajouté

- **Politique de sécurité du contenu (CSP)** (ADR-0022) : chaque page n'autorise que ses propres scripts (nonce par requête) et une liste fermée d'origines externes (Turnstile, API Adresse, avatars Google, stockages S3). Publiée d'abord en **Report-Only** : rien n'est bloqué, les violations sont journalisées via `POST /api/csp-report`. **Action serveur** : observer le journal, puis activer avec `CSP_ENFORCE=true` (voir `docs/production.md`).
- Fiche d'une église sans profil pastoral : un encadré l'explique et propose de créer un profil directement pour cette église.

### Modifié

- Page « Profils pastoraux » : l'église concernée est affichée, et la page peut cibler une église précise (`?churchId=`) — un Super Admin sans rôle dans une église pouvait jusque-là ni y créer de profil, ni lui désigner un responsable pastoral.
- Un profil pastoral cumule désormais ses droits de lecture avec ceux d'un rôle classique dans la même église (berger également STAR, par exemple).

### Corrigé

- **Sécurité — comptabilité** : la liste des demandes filtrée par département (`?departmentId=`) ignorait le périmètre de l'appelant, et la liste des séries n'en avait aucun ; un Responsable de département ou un Ministre pouvait lire les demandes et séries d'autres départements. La route locale des pièces jointes applique désormais les mêmes règles que le téléchargement principal (audit sécurité).
- La bascule vers la vue admin provoquait une erreur serveur ; un berger également STAR recevait une erreur sur les pages que la navigation lui proposait (Discipolat, Agenda de l'église…).
- Un berger sans rôle dans une église restait coincé en vue admin (sans bouton de bascule) après avoir choisi cette vue dans une autre église.
- Mode sombre : les listes déroulantes avaient un fond clair sur desktop, rendant leur texte illisible.

### Sécurité

- `dompurify` 3.4.16 : `npm audit --omit=dev` ne signale plus aucune vulnérabilité.
- Documentation de durcissement serveur (`docs/production.md`) : process Node lié à `127.0.0.1`, IP client fiable derrière Traefik, HSTS d'un an. **Action serveur** à appliquer sur la recette puis la production.

## [v1.28.0] - 2026-10-03

### Ajouté

- **Collecte des disponibilités** (spec 058, issue #612) : chaque mois, tous les STAR indiquent leur disponibilité (Disponible / Si besoin / Pas disponible) par événement depuis « Disponibilités » ; ouverture, clôture et relance automatiques et réglables (`availability:settings`), demandes ciblées à l'ajout ou au déplacement d'un événement, « Répondre pour… » par un responsable.
- **Événement déplacé ou annulé** (spec 059) : les STAR planifiés (en service, remplaçants), leurs responsables de département et les Ministres concernés sont prévenus (application + email selon « Planning et service ») quand un événement à venir change de date ou d'heure, ou est supprimé — directement ou par approbation d'une demande. Une notification par personne, même pour une série ; l'auteur voit combien de personnes ont été prévenues.
- **Changements de planning regroupés** (spec 060, issue #612) : un STAR reçoit désormais **un seul** récapitulatif de ses changements de service (« vous servez le… », « vous ne servez plus le… »), tous événements et départements confondus, une fois que son planning n'a plus changé pendant un délai réglable par église (15 minutes par défaut, de 5 minutes à 2 heures, dans « Disponibilités → Réglages »). Seul le changement net est annoncé (un service ajouté puis retiré ne produit rien) ; l'auteur n'est pas prévenu de ses propres modifications ; les événements passés sont ignorés. La recopie du planning et le retrait d'un département d'un événement préviennent aussi les STAR concernés.
- Une nouvelle demande d'intégration reçue par le formulaire public notifie l'équipe intégration (application + email).
- Grille de planning : disponibilité de chaque STAR, tri, compteur, avertissement en cas de placement d'un indisponible, « Interroger l'équipe » et « Relancer les sans-réponse ».

### Modifié

- Grille de planning : le STAR n'est plus notifié à chaque clic (affectation, retrait, changement de statut) ; voir « Changements de planning regroupés ». Les anciennes notifications immédiates, dont le lien menait à la grille par département, disparaissent.
- Tâches planifiées : un seul déclencheur, appelé toutes les 5 minutes, et un planificateur interne qui n'exécute chaque tâche qu'à son rythme (rappels quotidiens, récapitulatif secrétariat et relances horaires, collecte des disponibilités toutes les 15 minutes, au lieu de toutes les heures). L'état de chaque tâche est consultable (`cron_task_runs`) et l'échec de l'une n'empêche plus les autres (ADR-0021). **Action serveur** : passer `koinonia-cron.timer` à `OnCalendar=*:0/5` (voir `docs/production.md`).
- Menu desktop plus lisible : un seul espace ouvert à la fois, une seule surbrillance (la page ouverte), un séparateur distinct par niveau (sections du menu, blocs « libellé + filet », ministères repliables). Planning distingue vos pages personnelles du bloc « Départements » rangé par ministère ; Agenda, Personnes et Administration regroupent leurs pages (Église / Agenda pastoral, Intégration, Organisation / Accès / Plateforme). Le panneau « Plus » mobile est inchangé.
- Agenda pastoral : l'entrée de menu « Nouvelle entrée » disparaît ; le bouton « + Entrée directe » de la vue agenda devient « + Ajouter à l'agenda », et sa page explique ce qu'elle fait.
- « Absences » devient « Indisponibilités » : périodes uniquement (plus d'absence « sur certains événements »), plus les réponses « Pas disponible » à venir.
- Les anomalies constatées sur une salle réservée (checklist) envoient désormais un email par défaut (domaine « Salles », désactivable dans « Mon profil ») ; jusque-là, aucun email ne partait, même préférence activée.
- Le statut de service `INDISPONIBLE` n'est plus posable dans la grille : la disponibilité est dérivée (ADR-0020). Migration : les anciennes absences par événements et plannings `INDISPONIBLE` deviennent des réponses « Pas disponible ».

### Retiré

- Route `POST /api/cron/reminders`, doublon des rappels déjà envoyés par `POST /api/cron` et appelé par aucun minuteur.

### Corrigé

- La notification et l'email d'affectation d'une demande d'intégration menaient à une page inexistante ; ils ouvrent désormais la demande, et les anciens liens sont redirigés (#629).
- Notifications : un seul email par événement — le gabarit détaillé remplace l'email générique pour la comptabilité (nouvelle demande, fonds remis, changement de statut), les relances d'intégration et la relance d'offre d'emploi ; une nouvelle offre n'envoie plus d'email à un abonné qui ne l'a pas demandé (audit notifications).

### Documentation

- Roadmap : le rappel de suivi aux faiseurs de disciples, coché à tort, repasse « à faire ».

## [v1.27.0] - 2026-10-01

### Ajouté

- **Accompagnants déclarés du suivi pastoral** (spec 056) : sur `/care/parametres`, le
  Référent soins pastoraux peut désormais écarter un membre du MSDP de la liste des
  accompagnants possibles, ou ajouter nominativement un STAR d'un autre département. Un STAR
  qui rejoint le MSDP devient automatiquement accompagnant possible, sans action manuelle.
  Écarter ou retirer quelqu'un n'annule aucune demande déjà confiée.
- **Suppression des demandes du suivi pastoral et de l'intégration** (spec 057) : l'Admin et le
  Super Admin peuvent supprimer définitivement une demande de rendez-vous pastoral, un suivi de
  nouveau converti ou une demande d'intégration (doublon, test, demande d'effacement de la
  personne). L'historique, les notifications et, pour un rendez-vous planifié, l'entrée d'agenda
  sont effacés avec elle ; seule reste une trace de la suppression, sans donnée personnelle. Une
  demande dont est issu un suivi ou un rendez-vous ne peut être supprimée qu'après eux. Les
  notifications envoyées avant cette version et qui ne pointent pas vers la demande elle-même
  (« Nouvelle demande de RDV », « Accompagnement réaffecté », « Demande RDV à planifier ») ne
  peuvent pas lui être rattachées et restent affichées.

## [v1.26.3] - 2026-10-01

### Corrigé

- **Suivi pastoral : « Membre MSDP invalide ou hors périmètre » en confiant une demande** (#616) :
  tout STAR du MSDP proposé dans la liste des accompagnants peut désormais être choisi (seuls
  les responsables de département MSDP étaient acceptés).
- **Widget anti-robots absent sur les formulaires publics** (#616) : un commentaire en fin de
  ligne dans `shared/.env` était lu comme faisant partie de la clé Turnstile ; il est désormais
  ignoré.

## [v1.26.2] - 2026-09-30

### Corrigé

- **Formulaires publics bloqués par la vérification anti-robots** (#614) : sur la demande de
  rendez-vous pastoral (`/agenda-public`), le message « Veuillez compléter la vérification
  CAPTCHA » s'affichait sans widget, rendant l'envoi impossible. Les clés Turnstile sont
  désormais lues au démarrage du serveur (`TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` dans
  `shared/.env`, l'ancien nom `NEXT_PUBLIC_TURNSTILE_SITE_KEY` reste accepté) ; si elles
  manquent, le formulaire affiche « Formulaire temporairement indisponible » au lieu d'être
  inutilisable.

### Sécurité

- **Vérification anti-robots rétablie sur `/rejoindre`** (#614), contrôlée avant tout
  enregistrement.
- **Dépendances** (#611) : passage à nodemailer 10 et correctifs `npm audit`.

### Modifié

- **Panneau « Plus » sur mobile** (#613) : sections et pages mieux distinguées (groupes titrés
  « Mon service » / « Église », pastilles d'icône, en-tête de l'espace ouvert, retour « ‹ Menu »,
  compte et déconnexion regroupés en bas).

## [v1.26.1] - 2026-09-28

### Modifié

- **Panneau « Plus » sur mobile** (#608) : une seule liste d'espaces remplace les tuiles suivies
  d'un accordéon. Chaque espace indique son nombre de pages et ses compteurs ; le toucher fait
  glisser vers ses pages, « ‹ Espaces » revient à la liste. Un espace à une seule page (Accueil,
  Audio…) s'ouvre directement. Mêmes espaces et mêmes droits qu'avant.

## [v1.26.0] - 2026-09-27

### Ajouté

- **Nouveau design system** (spec 055, #606, ADR-0018) : toute l'interface est redessinée sur la
  charte ICC Rennes (violet, jaune, rouge, bleu ; Montserrat pour les titres, Source Sans 3 pour
  le texte), avec des couleurs plus lisibles et des statuts toujours accompagnés d'un mot.
- **Mode sombre** : chaque utilisateur choisit Clair, Sombre ou Système dans « Mon profil »
  (réglage propre à son navigateur).
- **Page « Aujourd'hui »** (`/accueil`), nouvelle page d'arrivée après connexion : prochain
  service, prochains rendez-vous, événements de l'église, demandes en cours et raccourcis, selon
  ce que chaque rôle voit déjà ailleurs.
- **Recherche** (`⌘K` / `Ctrl K`, ou la loupe sur mobile) : accès direct à toute page de son rôle,
  à un STAR ou à un événement.
- **Logo ICC Rennes et nouvelle icône d'application** (plumes), à la place de l'icône « PC ».

### Modifié

- **Navigation** : sur mobile, une barre du bas adaptée à chaque rôle (quatre destinations +
  « Plus », qui ouvre toutes les sections) ; sur ordinateur, une barre latérale regroupée par
  espaces (Planning, Agenda, Personnes, Demandes, Médias, Ressources, Administration),
  repliable. La couleur propre à l'église devient un filet sous la barre supérieure.
- **Grille de planning** : le statut de chaque STAR se choisit en un appui (En service, Debrief,
  Indisponible, Remplaçant) au lieu d'un menu déroulant, avec légende et décompte par statut.
- **Mon planning, événements, demandes, profil** : écrans refaits (carte « prochain service »,
  listes compactes sur mobile, choix du type de demande par tuiles).
- **Retours visibles** : chaque page affiche une silhouette de chargement, et les actions
  confirment leur réussite ou expliquent leur échec par un message en bas d'écran.
- Aucun droit ne change : chaque rôle retrouve exactement les mêmes sections et actions.

## [v1.25.0] - 2026-09-26

### Ajouté

- **Préférences de notifications par email** (spec 053, issue #581) : page « Mes notifications »
  (`/profile/notifications`) où chaque utilisateur choisit, par domaine (planning, demandes,
  suivi pastoral, intégration, comptabilité, salles, médias, compte et accès, emploi), s'il
  reçoit des emails — avec un interrupteur général. Les réglages détaillés existants de l'emploi
  restent inchangés et modifiables au même endroit.
- **Gestion des accès repensée** (spec 054, issue #583) : « Accès & rôles » (`/admin/access`)
  s'organise en trois onglets — **Personnes** (recherche par nom ou email, résumé des accès de
  chacun), **Par rôle** (tous les détenteurs d'un rôle, avec ajout direct) et **Demandes**
  (inchangé). Une fiche par personne réunit ses rôles, ses responsabilités (ministère,
  départements) et ses **accès hérités** — appartenance à un département spécialisé, profil
  pastoral, berger de famille, suivi pastoral en cours — affichés en lecture seule avec leur
  origine, y compris pour une personne qui n'a aucun rôle. Chaque rôle proposé est accompagné
  d'une phrase expliquant ce qu'il donne, et porte le même libellé sur tous les écrans.
- **Suivi pastoral** (spec 052, #590, ADR-0015) : nouvel espace `/care` qui réunit les demandes de
  rendez-vous pastoral (jusqu'ici dans l'agenda) et les suivis de nouveaux convertis MSDP
  (jusqu'ici dans l'intégration). Le Référent soins pastoraux qualifie chaque demande et la confie
  à un profil pastoral ou à un membre du MSDP ; la personne en charge fixe le rendez-vous, en
  saisit le compte rendu ou rend la demande avec un motif ; un rejet porte un motif qualifié. Le
  contenu de la demande reste confidentiel (lu par le référent et l'accompagnant seulement), les
  demandes d'une même personne sont rapprochées, et les relances sont réglables par église
  (`/care/parametres`, bandeau « À relancer ») avec des statistiques dédiées (`/care/stats`). Les
  formulaires de demande gagnent un champ « Votre message » facultatif ; un compte lié à sa fiche
  STAR n'a plus à redonner son statut ni son département. Le demandeur suit ses rendez-vous dans
  « Mes demandes ».
- **Suivi de l'accueil des nouveaux arrivants** (spec 051, #582) : une demande d'intégration peut
  être mise en attente (« à recontacter plus tard », « transmise au département mission »), dès
  le formulaire public (« contacté maintenant / plus tard ») ou en cours de suivi ; relances
  réglables par église (`/integration/parametres`) avec alerte à l'équipe et bandeau « À
  relancer », sans jamais d'abandon automatique ; historique des statuts sur la fiche ; le berger
  peut renvoyer une demande à l'intégration avec une raison ; un abandon exige désormais un motif
  (liste fixe et commentaire), repris sur la fiche, le tableau de bord et les statistiques.

### Modifié

- ⚠️ **Rôle « Qualificateur agenda » renommé « Référent soins pastoraux »** (spec 052) :
  `AGENDA_QUALIFIER` devient `PASTORAL_CARE_REFERENT` — les personnes qui le détenaient le
  conservent. Les demandes de rendez-vous pastoral et les suivis MSDP existants ont été repris tels
  quels dans `/care` par migration, et les anciennes adresses redirigent vers le nouvel espace.
  `/care` est réservé au Référent soins pastoraux et à l'administration de l'église (qualification
  et affectation), à la Secrétaire (consultation), et à l'accompagnant pour les seules demandes qui
  lui sont confiées : **un Ministre ou un Responsable de département n'y a pas accès** du seul fait
  de son rôle.
- **Décision d'envoyer un email désormais centralisée** : tous les sites de notification passent
  par le même mécanisme (`src/lib/notifications.ts`), qui applique la préférence de
  l'utilisateur avant tout envoi — plus aucune route ne décide seule d'envoyer un email. Un
  domaine activé envoie désormais **toutes** ses notifications par email, y compris celles qui
  n'étaient jusqu'ici que dans l'application (à défaut de gabarit dédié, un gabarit générique est
  construit depuis le titre et le message de la notification).
  ⚠️ **Conséquence à surveiller** : les domaines Planning et Emploi étant activés par défaut, des
  notifications qui ne partaient jamais par email jusqu'ici (désignation ouverture/fermeture,
  ajout/retrait de service, nouveau profil en recherche d'emploi, nouvelle mission/profil
  freelance) commenceront à en envoyer aux utilisateurs qui n'ont pas encore réglé leurs
  préférences — à vérifier en recette (volume) avant la mise en production.
- Plusieurs sites envoyaient déjà un email inconditionnel à un compte lié sans jamais vérifier de
  préférence (rappels de service, relance MSDP, planification de rendez-vous pastoral) —
  corrigés au passage pour respecter le nouveau mécanisme comme tout le reste.
- **Gestion des accès et des fiches STAR mise en cohérence avec le périmètre de responsabilité**
  (spec 054, issue #583) : un Ministre ou un Responsable de département ne peut plus, hors de son
  périmètre, repérer et fusionner des fiches en doublon, lier ou délier un compte à une fiche
  STAR, ni attribuer le rôle STAR en masse — ces gestes ignoraient jusqu'ici le périmètre que la
  consultation et la modification des fiches respectent déjà.
  ⚠️ **Perte de droits à signaler avant mise en production** : la validation des demandes
  d'accès et la liaison de comptes ne relèvent plus de `members:manage` mais d'`access:manage` —
  un **Responsable de département ne valide plus les demandes d'accès et ne lie plus de compte**
  (il gère toujours ses fiches STAR) ; ces deux gestes restent ouverts à l'administration de
  l'église et au Ministre pour son ministère. La Secrétaire, qui voyait déjà les demandes d'accès
  sans pouvoir les traiter, le peut désormais.
- La Secrétaire peut désormais réserver une salle (`rooms:reserve`) et exporter les statistiques
  de discipolat comme l'Admin (`discipleship:export`).
- **Retirer un STAR de son dernier département** le place dans « Sans département » au lieu
  d'être refusé ; le rattacher ensuite à un vrai département l'en sort automatiquement.
- Mise à jour des dépendances (minor/patch, #578 et #596) : `react` et `react-dom` 19.2.8 →
  19.3.0, `@aws-sdk/client-s3` et `@aws-sdk/s3-request-presigner` 3.1128.0 → 3.1138.0,
  `html2canvas-pro` 2.4.2 → 2.4.4, `tsx` 4.23.13 → 4.23.15, `@types/react`/`@types/react-dom`
  → 19.3.0, `@types/node` 25.9.5 → 25.9.8.

### Sécurité

- `next` et `eslint-config-next` 16.3.4 → 16.3.6 : la 16.3.6 corrige GHSA-vcvr-r3jv-pc5j
  (exécution de code à distance dans `next/og` `ImageResponse`).
- Sauvegarde et restauration de la base : `mysqldump`/`mysql` sont désormais invoqués par un
  chemin absolu résolu une fois, et non plus par leur nom (Sonar #539).

### Corrigé

- **Dossiers d'accueil et parcours d'intégration accessibles au-delà de l'équipe dédiée**
  (spec 054, issue #583) : la garde d'accès approximait « Admin/Secrétaire » par la permission
  `members:manage`/`events:manage`, détenue aussi par tout Ministre et tout Responsable de
  département quel que soit son département. Ces deux rôles n'y accèdent plus, sauf s'ils
  appartiennent par ailleurs à l'équipe d'accueil (fonction de département `INTEGRATION`/`MSDP`).
  La même faille existait sur la liste des comptes utilisateurs et la suppression d'un compte
  préparé à l'avance (`/api/users`) : elle est corrigée de la même façon.
- **Église créée depuis l'application sans département système** : l'onboarding d'une église ne
  créait pas le ministère « Système » / département « Sans département » (seules les églises
  existant en mars 2026 l'avaient reçu par migration), ce qui faisait échouer la création d'un
  disciple sans fiche STAR — et, désormais, le retrait d'un STAR de son dernier département — sur
  ces églises.
- **Demandes d'intégration rouvertes dans un état incohérent** (spec 051) : la réouverture propose
  désormais de reprendre le suivi ou de repartir de zéro, le berger dessaisi en est informé, et
  une migration a remis en ordre les demandes déjà rouvertes.
- **Suivi pastoral** (spec 052) : l'accompagnant désigné est prévenu dans l'application **et** par
  email (l'email ne partait que vers un profil sans compte) ; les relances couvrent aussi les
  suivis de nouveaux convertis.
- **Lien « Mon profil » invisible sur mobile** pour un compte sans photo (#597) : une icône
  générique remplace l'avatar absent.

## [v1.24.0] - 2026-09-14

### Ajouté

- **Absence ciblée par département et par événement** (spec 050, issue #557) : un STAR servant
  dans plusieurs départements peut désormais déclarer une indisponibilité restreinte à certains
  départements et/ou à des événements précis, plutôt qu'obligatoirement une période sur tous ses
  départements. Une absence déjà déclarée reste affichée à l'identique (valeurs par défaut
  rétrocompatibles).
- **Fonction de département « Photos »** (spec 049, issue #556) : la gestion des photos
  d'événements peut être confiée à un département distinct de Production Média, qui garde les
  visuels et les demandes de visuels. Une église qui n'attribue pas cette fonction conserve le
  fonctionnement actuel (Production Média gère les photos).

### Modifié

- **Refonte de l'espace Communication & Production** (spec 049, issues #555/#556) : les onglets
  laissent place à une page d'accueil à cartes filtrées selon les droits — **Photos**
  (ex-Événements médias), **Visuels** (ex-Projets et demandes de visuels), **Réseaux sociaux** —
  avec ce qui attend sur chaque carte ; accès direct au contenu lorsqu'une seule activité est
  accessible. L'espace Audio suit la même mécanique.
- **Partages centralisés** (spec 049) : l'écran « Collections » disparaît au profit d'une action
  « Partager une sélection » dans Photos et Visuels, et d'un bouton « Partages » sur l'accueil
  (nombre de liens actifs, consultation, copie, révocation). L'étiquette d'un lien de partage est
  désormais obligatoire pour distinguer les liens dans cette liste. Anciens liens internes et
  liens de partage déjà émis inchangés.
- **Multi-sélecteur de départements** : libellés longs (ministère, fonction) lisibles dans la
  configuration des fonctions de département.
- **Visibilité des absences pour un responsable au périmètre restreint** (spec 050) : un
  responsable de département/ministre ne voit plus une absence ciblée uniquement sur des
  départements hors de son périmètre, même si elle porte sur un STAR qu'il gère par ailleurs.

### Corrigé

- **Liens de partage média redemandant une authentification** : les pages de partage par jeton
  (galerie, validation, téléchargement, collection) ne sont désormais plus soumises au contrôle
  de session — seules leurs routes API l'étaient déjà déclarées publiques dans le manifeste du
  module, pas les pages elles-mêmes.

## [v1.23.0] - 2026-09-12

### Ajouté

- **Modules optionnels réellement appliqués au déploiement** (spec 038) : le réglage
  `ENABLED_MODULES`, jusqu'ici sans effet, détermine désormais pour de vrai les modules actifs
  d'une instance.
- **Feuille d'annonces d'un culte** (spec 040) : dépôt d'un document (docx/PDF, 20 Mo max) par
  événement, consultable par le Secrétariat, la Coordination générale, tout responsable de
  département et les STAR de la Modération — remplace la circulation par WhatsApp/mail.
- **Service d'ouverture et de fermeture de l'église** (spec 041) : désignation d'un ouvrant et
  d'un fermant par événement, réservée à la Sécurité et à n'importe quel membre du Secrétariat ;
  notification du désigné et de tout retrait.
- **Pastille « nouvelles offres »** (spec 042) : l'entrée *Offres* du menu affiche le nombre
  d'offres publiées depuis la dernière visite.
- **Regroupement et ergonomie de la navigation** (spec 043) : fusion de « Communication » et
  « Production Média » sous un espace unique **Communication & Production** ; centralisation du
  RDV pastoral et de la demande comptable dans « Mes demandes » ; bandeau de préparation
  repliable sur la page événement ; fusion du menu Événements du STAR ; renommage des « Feuilles
  d'annonces » en « Trame des annonces ».
- **Événements d'équipe** (spec 044, issue #522) : rendez-vous internes à un département
  (répétition, réunion, formation), distincts des événements d'église, visibles en lecture seule
  par les membres du département dans « Mon planning ».
- **L'équipe Secrétariat porte les droits du Secrétariat** (spec 045, ADR-0014) : les membres
  d'un département de fonction Secrétariat peuvent désormais créer/modifier/supprimer les
  événements de l'église, au même titre que le rôle Secrétaire — plus seulement son porteur
  nominal.
- Raccourci « Gérer les événements » depuis l'agenda de l'église.
- Renommage de « Gestion » en un libellé explicite dans le menu Événements ; déplacement de la
  Comptabilité dans *Opérations* (spec 039).

### Corrigé

- **Fuite du périmètre d'appartenance d'un STAR dans sa responsabilité** : un compte STAR de son
  département d'appartenance, promu Responsable d'un *autre* département, héritait à tort de la
  responsabilité (droits d'écriture **et** lien de menu Planning) de son département
  d'appartenance en plus de celui qui venait de lui être assigné — violation d'ADR-0013 corrigée
  dans `getUserDepartmentScope` et dans le calcul des liens du menu Planning.
- Préparation du culte : ordre d'affichage, boutons, navigation mensuelle et erreurs d'accès.
- Lecture de la trame des annonces restreinte aux populations prévues par la spec 040.
- Le bouton Supprimer d'un événement d'équipe récurrent n'ouvrait pas la modale de confirmation.
- Débordement horizontal des onglets et du bouton WhatsApp sur la page Offres d'emploi.
- Tiroir de navigation mobile tronqué sous la barre d'outils du navigateur ; débordement
  horizontal correctement contenu par `<body>` plutôt que `<html>`.
- `buttonClasses` de nouveau appelable depuis un composant serveur.

### Modifié

- Déplacement de la logique des routes `members/lookup` et `members/[id]/departments` vers un
  service dédié (frontière module).
- Cliquet CI sur les routes important Prisma directement relevé à 148.

## [v1.22.0] - 2026-09-08

### Ajouté

- **Rattachement d'une personne à une nouvelle église** (spec 037) : un compte déjà lié à un
  STAR dans une église peut désormais être rattaché à un STAR d'une autre église. Quatre verrous
  circulaires levés — pour entrer dans une église, il fallait déjà y être : la recherche admin ne
  renvoyait que les comptes de l'église courante, l'écriture du lien exigeait ce même
  rattachement, l'écran des accès filtrait pareil, et le profil ne proposait que les églises déjà
  rejointes.
  - `GET /api/users/search` cherche aussi par email **exact**, cross-église ; la recherche par
    nom reste strictement bornée à l'église courante.
  - `POST /api/member-user-links` n'exige plus de rattachement préalable : il résout la cible par
    `userId` ou email exact, et crée le compte sur confirmation explicite (`confirmCreate`) si
    l'adresse est inconnue.
  - `/profile` propose toutes les églises de la plateforme — comme `/no-access` le fait déjà pour
    un utilisateur sans église — moins celles où la personne a déjà un rôle, un lien ou une
    demande en attente.

### Modifié

- **Service d'admission partagé** `admitToChurch()` (`src/lib/admission.ts`), extrait de la
  transaction d'approbation d'une demande de liaison : il lie le STAR **et** attribue un rôle
  (STAR par défaut si aucun rôle dans l'église) — lier sans donner d'accès laissait la personne
  dans une église sans y avoir accès. La route d'approbation délègue à ce service sans changement
  de comportement, couvert par des tests de non-régression écrits avant l'extraction (ce chemin
  n'avait aucun test).
- `displayName` n'est plus écrasé s'il existe déjà lors d'un rattachement.
- **Cliquet CI sur les routes important Prisma** (chantier 1 de `docs/roadmap-modularite.md`) :
  `npm run lint:prisma-boundary` compare le nombre de route handlers important Prisma
  directement à un seuil committé (`scripts/prisma-boundary-baseline.txt`, à 147). Le compte ne
  peut plus remonter, et toute baisse doit verrouiller le progrès en abaissant le seuil dans le
  même commit.

### Sécurité

- La correspondance **email exacte** de `GET /api/users/search` traverse volontairement la
  frontière multi-tenant, contrairement à la recherche par nom. Jamais de `contains` sur l'email :
  il faut déjà connaître l'adresse complète, aucune énumération n'est possible. Même compromis
  qu'un « mot de passe oublié » standard. Documentée dans `docs/security-exceptions.md`.

### Documentation

- `docs/api.md` et `docs/security-exceptions.md` (entrée T11 mise à jour + nouvelle entrée).
- Note de correction sur la spec 036 : son critère d'acceptation reste vrai (le partage audio ne
  propose toujours aucune liste d'églises), mais sa justification — « aucun annuaire d'églises
  exposé » — ne l'est plus, `/profile` exposant désormais la liste complète par cohérence avec
  `/no-access`.

## [v1.21.1] - 2026-09-06

### Corrigé

- **Formulaire public d'intégration famille inutilisable en production**
  (`/rejoindre/[churchSlug]`) : `NEXT_PUBLIC_TURNSTILE_SITE_KEY` est inlinée dans le bundle
  client au moment du build (`npm run build`), pas lue au runtime — le pipeline CI qui produit
  l'artefact déployé (`.github/workflows/ci.yml`) ne la passait pas à cette étape, le widget
  Turnstile ne s'affichait donc jamais, mais la soumission continuait d'exiger un jeton
  (fail-closed volontaire, spec 030) : impossible de valider le formulaire, sans CAPTCHA visible
  pour le résoudre. Turnstile est retiré de ce formulaire (la protection anti-spam repose
  désormais uniquement sur le rate-limit IP existant de `POST /api/integration/requests`) ; le
  formulaire de demande de RDV pastoral (`/agenda-public`) conserve Turnstile et récupère malgré
  tout la clé désormais correctement propagée au build (`ci.yml` et `deploy-staging.yml`).

## [v1.21.0] - 2026-09-06

### Ajouté

- **Adresse postale dans l'export des demandes d'intégration** : la colonne « Adresse »
  s'intercale entre « Email » et « Ville » et reprend l'adresse saisie sur le formulaire, cellule
  vide si non renseignée. La spec 033 excluait volontairement l'adresse précise au profit de la
  seule ville ; la décision est révisée, la répartition géographique par famille d'impact se
  faisant à l'adresse. Les notes internes et le motif d'abandon restent exclus de l'export.

### Modifié

- Mise à jour des dépendances (minor/patch) : `next` et `eslint-config-next` 16.3.3 → 16.3.4,
  `@aws-sdk/client-s3` et `@aws-sdk/s3-request-presigner` 3.1118.0 → 3.1124.0, `sharp` 0.35.3 →
  0.35.4, `mariadb` 3.5.3 → 3.5.4, `html2canvas-pro` 2.4.0 → 2.4.1, `tsx` 4.23.12 → 4.23.13.

### Documentation

- Achèvement de l'accentuation française de `docs/api.md` et correction d'une fence de code
  orpheline.

## [v1.20.0] - 2026-09-03

### Ajouté

- **Partage de bibliothèque audio entre églises** : une église peut ouvrir sa bibliothèque de
  cultes publiés à d'autres églises de la plateforme, depuis les paramètres de l'espace Audio.
  Le partage est unilatéral et dirigé — l'église propriétaire décide seule, en saisissant
  l'identifiant de l'église destinataire, sans qu'aucun annuaire des églises ne soit exposé aux
  administrateurs d'église. Chez l'église destinataire, les cultes reçus apparaissent dans la
  bibliothèque avec une marque d'origine et un filtre par église, qui n'apparaît que s'il y a
  effectivement un partage. L'accès est strictement en écoute : ni dépôt, ni publication, ni
  dépublication, ni génération de lien public sur le contenu d'autrui. Voir
  `specs/036-partage-bibliotheque-audio/`.

### Documentation

- **Dossier d'Architecture Technique (`docs/dat.md`)** : nouveau document de synthèse donnant la
  vue d'ensemble de l'architecture (fonctionnelle, applicative, données, sécurité,
  infrastructure, exploitation). Il référence les documents détaillés au lieu de les dupliquer —
  chacun reste la source de vérité sur son domaine.
- **ADR-0010** : accès transverse inter-églises borné au module demandeur — un partage entre
  églises s'implémente par un helper dédié au module concerné, jamais en élargissant
  `requireChurchPermission`.
- Mise en cohérence de la documentation technique avec le code : tableaux de permissions par
  rôle complétés (rôles et permissions manquants), champs audio non documentés ajoutés dans
  `database.md`, arborescence `/audio` et `/api/audio` ajoutée dans `architecture.md`,
  endpoints de partage documentés dans `api.md`.
- **Description du projet réécrite** (`README.md`, `docs/dat.md`, `CLAUDE.md`) : la précédente
  réduisait Koinonia à la gestion des plannings de service alors que l'application couvre onze
  modules métier. La nouvelle énonce le périmètre réel et le constat d'origine — sortir la vie
  de service des groupes WhatsApp et des tableaux Excel pour la ramener à une source de vérité
  unique.
- **Accentuation française normalisée** dans toute la documentation (`README.md`, `CLAUDE.md`,
  `CHANGELOG.md`, `docs/*.md`) : le corpus mélangeait des passages anciens sans accents et des
  ajouts récents accentués. Les blocs de code, le contenu entre backticks, les arborescences
  ASCII, les URLs et les valeurs d'enum sont restés inchangés ; `specs/` est exclu, les specs
  livrées étant des artefacts historiques.

### Sécurité

- Monté `fast-uri` en 3.1.7 via override (GHSA-5jgf-p345-68v8, GHSA-f65p-4m7j-42xc,
  GHSA-fph4-wmhf-6fwf, GHSA-jqff-g426-hqxp) — dépendance transitive de prisma 7.10 (ajv), la
  porte `npm audit --omit=dev --audit-level=high` de la CI.

## [v1.19.0] - 2026-09-01

### Ajouté

- **Module audio — publication des cultes par l'équipe de captation** : la diffusion audio des cultes, à l'arrêt depuis juin 2026 faute de temps de montage, redevient possible sans éditeur audio ni accès au serveur. L'équipe dépose l'enregistrement (séquences déjà découpées ou culte complet), nomme et ordonne les séquences (louange, prière des STAR, sainte cène, dîmes et offrandes, prédication, annonces…), puis publie. Le rendu sonore est normalisé automatiquement — fin de la saturation et des écarts de volume d'une séquence à l'autre — et la publication produit une page d'écoute partageable par lien.
- **Espace Audio accessible depuis la navigation** : le module était atteignable uniquement en tapant son adresse. Une entrée « Audio » apparaît désormais dans le menu, ouvrant un espace à trois onglets aux droits distincts : « (re)Écouter », « Production » (file d'attente, dépôt, nommage, publication) et « Paramètres » (couverture par défaut, modèle de séquences). La fiche d'un événement signale l'enregistrement qui lui est rattaché, on revient à la file depuis un culte ouvert, et la hiérarchie des actions (déposer, publier, dépublier, supprimer) a été reprise d'ensemble. La page `/admin/audio/settings`, jamais mise en production, est supprimée ; le département de captation se configure comme une fonction de département.
- **Bibliothèque d'écoute des cultes, ouverte à tous les membres** : l'onglet « (re)Écouter » liste tous les cultes publiés de l'église et les rend consultables sans lien de partage — auparavant, seul un STAR programmé sur l'événement y avait accès. Un membre absent au culte, ou qui cherche une prédication d'il y a trois mois, la retrouve désormais depuis l'application. La permission `audio:listen` est accordée à tous les rôles, STAR compris.
- **Reprise de l'historique audio d'Audiobookshelf** : les quelque 110 cultes et prédications publiés depuis mi-2024 sur l'application tierce Audiobookshelf ont été rapatriés dans la bibliothèque d'écoute (date, orateur quand il est connu, séquences nommées, reprise de lecture), ce qui permet d'arrêter le second outil. Opération ponctuelle par script, sans écran ni import automatique.
- **Filtres et tris multicritères de la file Production audio** : la file n'offrait qu'un filtre de statut et aucun tri au choix, ce qui devenait ingérable avec l'arrivée de l'historique migré. Elle accepte désormais plusieurs critères combinables et un tri sur la colonne pertinente.
- **Vue semaine multi-salles et suivi de ses réservations (`/rooms`)** : nouvelle vue « Semaine » (par défaut) en grille salles × jours — une ligne par salle, une colonne par jour — pour voir toutes les salles d'un coup et repérer immédiatement celles qui sont libres ; le calendrier mensuel devient lui aussi multi-salles et le choix d'une salle passe de sélection obligatoire à filtre facultatif. Un encart « Mes réservations » repliable, toujours visible quelle que soit la vue, liste les prochaines réservations de l'utilisateur avec les actions de main courante (déclarer l'ouverture/la fermeture) au plus près. Les réservations de l'utilisateur sont mises en évidence dans les grilles.
- **Emails multiples pour les notifications comptabilité et secrétariat** : une église peut désormais déclarer plusieurs adresses email de notification pour la comptabilité (nouvelle demande financière) et pour le secrétariat (digest planning hebdomadaire), au lieu d'une seule adresse par canal.
- **Export Excel des demandes d'intégration** : la liste des demandes d'intégration peut être exportée au format `.xlsx`. Le fichier contient exactement les demandes affichées à l'écran — les filtres actifs sont respectés, sans exception cachée. Les notes internes, le motif d'abandon et l'adresse postale en sont volontairement exclus. L'export est réservé aux rôles qui voient l'ensemble des demandes de leur église et il est tracé dans le journal d'audit.
- **Cycle de vie des offres d'emploi** : une offre publiée ne reste plus indéfiniment en ligne. Passé 60 jours sans modification, son auteur est relancé — par email et par notification dans l'application — pour confirmer qu'elle est toujours d'actualité, un bandeau et un bouton « Toujours d'actualité » apparaissant sur la page de l'offre. Sans réponse sous 14 jours, l'offre est archivée automatiquement. Toute modification de l'offre vaut confirmation et remet le compteur à zéro. Les offres dont la date limite de candidature est dépassée sont soldées de la même façon.
- **Message récapitulatif des offres au format WhatsApp** : un bouton « Copier pour WhatsApp » dans la liste des offres compose un message texte prêt à coller dans une conversation, résumant les offres affichées (le filtre de type actif est respecté) avec pour chacune son type, son intitulé, son entreprise, son lieu, sa date limite et le lien vers son détail. Les coordonnées de contact déposées par l'auteur n'y figurent pas : le message est destiné à être transféré, elles restent accessibles dans l'application. Si la copie automatique échoue, le texte est affiché à l'écran pour être copié manuellement.

### Modifié

- **Redirection après connexion selon le rôle** : tout le monde atterrissait sur `/dashboard`, page interdite à une partie des profils. Chacun arrive désormais sur la page correspondant à son rôle.

### Corrigé

- **Corrections audio invisibles pour ceux qui avaient déjà écouté** : les pistes étant mises en cache très longtemps sur l'appareil de l'auditeur, un culte remonté après publication (coupure d'un passage, réparation d'un problème de son) continuait d'être entendu dans son ancienne version, sans moyen de s'en apercevoir. Les pistes sont désormais adressées par leur contenu : une correction publiée est servie immédiatement.
- **Reprise fiable de la migration Audiobookshelf après un échec partiel** : un culte dont l'import échouait après création de données mais avant enregistrement de son traitement était réimporté en double à la relance, et la commande d'annulation ne pouvait pas le nettoyer. Un journal transactionnel garantit désormais la reprise.
- **Connexion impossible tant que les données du navigateur n'étaient pas purgées** : lorsqu'une session avait disparu côté serveur (expiration, réinitialisation) ou qu'une tentative de connexion Google avait échoué en cours de route, les cookies laissés derrière bloquaient toute nouvelle connexion — et rien ne les supprimait. L'utilisateur devait vider les données du site dans son navigateur, opération hors de portée de la plupart. Ces cookies sont désormais nettoyés automatiquement au retour sur la page de connexion, et un lien « Problème de connexion ? » permet de forcer cette remise à zéro en un clic.
- **Réservations de soirée affichées la veille dans le calendrier des salles** : le regroupement des réservations par jour se faisait sur la date universelle (UTC) et non la date locale ; une activité commençant tard le soir apparaissait le jour précédent.
- **Version affichée en recette figée sur la dernière version publiée** : le pied de page de l'environnement de recette affichait la version de `package.json`, qui n'est incrémentée qu'à la publication — la version annoncée n'était donc pas celle de la branche en cours de validation. Elle indique désormais le code réellement déployé (`1.19.0-abc1234`). La production est inchangée.
- **Tour guidé et guide utilisateur décalés par rapport à l'application** : le tour ne présentait ni la section « Ressources » (Salles, Comptabilité, Emploi) ni « Gestion pastorale », et son étape sur le discipolat ne s'affichait plus depuis que celui-ci a rejoint la section « Communauté ». Les intitulés « Membres (STAR) » et « Demandes » ont par ailleurs été réalignés sur les sections « Communauté » et « Opérations ». Le rôle Qualificateur d'agenda ne recevait aucune étape le concernant.
- **Guide utilisateur incomplet** : les Absences et les Tâches de département n'y figuraient pas du tout ; les paramètres audio et la dépublication d'un culte, le cycle de vie des offres d'emploi et leur récapitulatif WhatsApp, l'export Excel des demandes d'intégration et les sauvegardes de configuration ont été ajoutés. La fiche Salles décrit désormais la vue semaine multi-salles. Une capture d'écran non encore publiée affiche un cadre « Capture à venir » au lieu d'une image cassée.

### Sécurité

- **Périmètres d'accès réellement appliqués (spec 031)** : Koinonia distinguait depuis l'origine la permission (« a-t-il le droit ? ») du périmètre (« sur quel ministère, quels départements ? ») sans presque jamais appliquer la seconde. Un responsable de département pouvait créer et supprimer les tâches et consignes d'un département dont il n'a pas la charge ; un STAR pouvait obtenir par les routes de données la composition, les statistiques et le planning mensuel de n'importe quel département de son église, que l'interface lui masque pourtant. Le périmètre département/ministère est désormais appliqué aux routes et aux pages concernées, statistiques de planning comprises. Un STAR « pur » perd l'accès à la grille par département et au module Salles, et conserve « Mon planning », ses événements et l'auto-déclaration d'absences. La gestion des accès par un Ministre passe sur `access:manage`, bornée à ses ministères et aux rôles rattachables.
- **Isolation inter-églises des contrôles de permission (spec 024)** : les droits étaient évalués en agrégeant les rôles détenus dans *toutes* les églises de la personne, puis l'action s'appliquait à l'église courante choisie côté navigateur. Un Admin de l'église A, simple STAR dans l'église B, pouvait ainsi agir dans B avec les droits qu'il détient dans A. Toute vérification de permission cible désormais une église explicite, celle de la ressource visée faisant autorité. Les tableaux de bord Média, Secrétariat et Communication calculaient encore leurs permissions hors église courante : corrigé.
- **Autorisation à l'échelle de l'objet pour les médias et les pièces comptables (spec 025)** : un lien public de validation délégué à un *projet* média n'était soumis à aucun contrôle de périmètre — son porteur pouvait désigner n'importe quelle photo de la plateforme, toutes églises confondues, pour en obtenir l'original haute définition et en changer le statut. Le rattachement de l'objet visé est désormais vérifié sur ces chemins.
- **Retrait de l'intégration SSO MRBS (spec 027)** : la connexion unique avec l'application externe de réservation reposait sur un cookie de session partagé à l'échelle du domaine parent, donc lisible par tout service hébergé sur un sous-domaine. La réservation de salles étant assurée nativement par Koinonia, l'intégration et le cookie partageable sont supprimés plutôt que sécurisés.
- **Preuve d'humanité sur le formulaire public « Rejoindre une famille » (spec 030)** : chaque soumission déclenchait sans contrôle une géolocalisation externe, la création d'une demande d'intégration et d'un dossier de parcours, et surtout l'envoi d'un email de confirmation à une adresse choisie par celui qui remplit le formulaire — de quoi faire émettre des emails depuis le domaine de l'église et en abîmer la réputation d'expéditeur.
- **Bornes de dépôt et statut publié réellement vérifiés côté serveur (spec 029)** : la limite de taille des fichiers média n'était appliquée qu'à la taille *annoncée* par le navigateur, et publier deux fois le même culte simultanément déclenchait deux fois le même travail de rendu.
- Clé de limitation de débit, référence de déploiement et bornes d'upload audio corrigées ; graphe de dépendances de production ramené à zéro vulnérabilité, avec une porte dédiée en CI.
- Montée de `mysql2` (tiré par `prisma`) en 3.24 via un override : l'avis GHSA-3f6p-5ww8-9rcr (déclassement du plugin d'authentification vers `mysql_clear_password`, fuite des identifiants en clair) touchait la version 3.15 embarquée.

### Technique

- Retrait d'une table leurre `__prisma_migrations` (deux underscores) créée puis supprimée par deux migrations : sans lien avec la table interne de Prisma (`_prisma_migrations`, un seul underscore), elle n'avait aucun effet mais sa ressemblance suffisait à faire diagnostiquer à tort une corruption de l'historique des migrations. Règle correspondante ajoutée à `docs/database.md`.
- Verrouillage par test du nom du cookie de session attendu par le middleware : ce nom était supposé plutôt que lu depuis Auth.js, et un renommage lors d'une future montée de version aurait rendu tout le monde non authentifié, en silence.
- Extraction de la protection contre l'injection de formules dans les exports Excel, jusque-là dupliquée à l'identique dans trois routes et couverte par aucun test.
- Jeu de données de formation : le seed de développement accepte désormais une fixture externe (`SEED_FIXTURE_FILE`), ce qui permet de monter un environnement sur la structure et les comptes réels d'une église, avec un contenu métier entièrement fabriqué. Un script convertit l'export de configuration en fixture. Procédure documentée dans `docs/staging.md`.
- Diffusion audio : présence du fichier en cache garantie avant délégation du service à nginx, pour éviter une réponse vide sur une piste jamais encore demandée.
- Avertissements de lint soldés, seuil de couverture relevé et image de développement mise à jour.
- Déploiement : l'épinglage d'empreinte SSH est retiré — `scp-action` et `ssh-action` négocient deux clés d'hôte différentes, aucune empreinte unique ne convient ; risque documenté et accepté.
- Réinitialisation du seed rendue indépendante de l'ordre et du nombre de modèles : la liste des tables à vider était tenue à la main et avait dérivé (19 modèles sur 69 y manquaient), sans conséquence sur une base de développement mais bloquant sur toute base ayant réellement servi.

## [v1.18.0] - 2026-08-23

### Ajouté

- **Relance d'inactivité pour les suivis MSDP bloqués** : un suivi MSDP (appel au salut) non terminal resté sans mise à jour depuis 7 jours déclenche désormais une alerte automatique au conseiller assigné, ou à l'équipe MSDP si aucun conseiller n'est assigné — même mécanisme que celui déjà en place pour les demandes d'intégration familiale.
- **Guide utilisateur complété** : les modules Salles, Agenda pastoral, Comptabilité, Emplois et Intégration, absents du guide in-app malgré leur présence dans l'application, sont désormais documentés avec captures d'écran.

### Modifié

- **Rôle Reporter intégré au tableau des rôles transverses** : la page Accès & rôles gérait le rôle Reporter dans un onglet dédié, séparé des autres rôles transverses (Secrétaire, Faiseur de Disciples...) ; il est désormais géré au même endroit qu'eux, pour plus de cohérence.

### Technique

- Suppression de la route cron dupliquée `/api/cron/integration-inactivity`, orpheline depuis l'ajout de l'orchestrateur `/api/cron` principal.
- Introduction de la pratique des ADR (Architecture Decision Records) dans `docs/adr/`.

## [v1.17.1] - 2026-08-16

### Corrigé

- **Formulaire public « rejoindre l'église » inaccessible aux visiteurs non connectés** : le middleware bloquait les appels API du formulaire `/rejoindre/[churchSlug]` (création de demande, suggestion de famille) faute d'authentification, alors que ces routes sont conçues pour être publiques. Ajout d'un rate-limit par IP sur ces deux routes désormais accessibles sans session.

## [v1.17.0] - 2026-07-30

### Ajouté

- **Backup pour un tiers et gestion des absences par le Secrétariat** : quand un Super Admin, Admin, Secrétaire, Ministre ou Resp. département déclare ou modifie l'absence d'un STAR qui est lui-même Resp. département ou Ministre, l'option de désigner un backup est désormais proposée — avec le périmètre de la personne absente, jamais celui du déclarant. Le rôle Secrétaire peut désormais déclarer, modifier et annuler une absence pour n'importe quel STAR de l'église (comme Admin/Super Admin), plus seulement consulter la vue transverse.

### Corrigé

- **Export du planning STAR tronqué (copier image / télécharger PNG / export PDF)** : régression introduite par une mise à jour automatique de la librairie `html2canvas-pro` (2.3.1), corrigée en amont par l'éditeur — mise à jour vers 2.3.2.

## [v1.16.0] - 2026-07-30

### Ajouté

- **Évolutions du module Absences** : lors de la déclaration de sa propre absence, un Resp. département ou un Ministre peut désigner un ou plusieurs backups (STAR de son périmètre, Ministre de son ministère, ou pair Resp. département du même ministère) — notifiés de leur désignation et visibles dans la vue transverse. Une absence non passée peut désormais être modifiée (période, motif, backups) plutôt qu'annulée puis recréée, avec réévaluation des conflits. Nouvelle vue « frise temporelle » en alternative au tableau. Export Excel de la vue d'ensemble, respectant les filtres actifs. À la déclaration, la date de fin se pré-remplit sur la date de début.
- **Import des réservations futures MRBS vers Koinonia** : script d'import ponctuel (`prisma/scripts/import-mrbs-reservations.ts`) réutilisant le service métier de réservation (conflits, main courante), idempotent, avec option de rattachement des réservations sans créateur lié à un compte de repli.

## [v1.15.0] - 2026-07-29

### Ajouté

- **Gestion des absences des STAR** : un STAR peut déclarer ses absences prévues (ou son resp. de département/ministre pour son périmètre), avec détection de conflit à la volée avec le planning existant (badge visuel, notifications), vue transverse filtrable par ministère/département/rôle, et annulation. Nouvelles permissions `absences:view`/`absences:manage`.
- **Gestion des salles et de leur réservation** : réservation de salles multi-église (salles possédées + partagées via liste blanche), récurrence propre ou alignée sur un événement, refus immédiat en cas de conflit, main courante par réservation (déclaration d'ouverture/fermeture, contrôle par une équipe dédiée Sécurité/Entretien). Vue calendrier par salle, filtres/tri sur toutes les vues (liste, admin salles, contrôle des mains courantes), détail complet d'une main courante consultable à tout moment, saisie multi-lignes pour les notes/écarts.
- **Harmonisation et ergonomie du module Absences** : recherche par nom, filtre statut (historique des absences annulées accessible), filtre de période et tri sur la vue d'ensemble ; signal de conflit uniforme et cliquable depuis le planning, menant directement au détail de l'absence concernée ; ergonomie mobile des filtres.

### Corrigé

- **Confirmation avant les actions destructives non protégées** : plusieurs actions irréversibles (annulation d'une absence, suppression d'une pièce jointe comptable, refus/annulation d'une demande, rejet d'une demande d'agenda, suppression d'une note de planning) s'exécutaient au premier clic sans confirmation. Une confirmation est désormais requise, cohérente avec le reste de l'application.
- **Consolidation préventive des liens de partage média** (suite à v1.14.1/v1.14.2) : les pages publiques « Collection » et « Validateur »/« Pré-validateur » dupliquaient elles aussi leur logique de récupération de données depuis leur route API, avec le même risque de divergence silencieuse. La logique est désormais centralisée (`resolveCollectionData`, `resolveValidatorData`) et partagée entre routes API et pages SSR.
  - Bug latent corrigé au passage : la page « Collection » ignorait le paramètre `includeAllPhotos` d'un token (elle filtrait toujours sur les photos approuvées, contrairement à sa route API) — un lien collection configuré pour tout afficher masquait les photos non validées.
  - La page « Validateur »/« Pré-validateur » appelait deux fois la validation du token à chaque chargement, comptabilisant deux usages au lieu d'un dans les statistiques du lien.

## [v1.14.2] - 2026-07-18

### Corrigé

- **Pages publiques de téléchargement/galerie toujours vides sur les projets** : le correctif v1.14.1 avait bien réparé les routes API `/api/media/download` et `/api/media/gallery`, mais les pages publiques SSR (`/media/d/[token]`, `/media/g/[token]`) dupliquaient la même logique de récupération dans leur propre `page.tsx` — sans jamais avoir été alignées sur le fix. Un lien de partage sur un projet continuait donc d'afficher 0 média à l'ouverture. La logique de résolution (événement → photos, projet → fichiers) est désormais centralisée dans `resolveDownloadData`/`resolveGalleryData` (module `media`) et partagée par les routes API et les pages SSR, pour éviter toute nouvelle divergence.

## [v1.14.1] - 2026-07-18

### Corrigé

- **Liens de partage des projets médias** : les liens « Téléchargement (validées) », « Téléchargement (toutes) » et « Galerie » créés sur un projet média n'affichaient aucun contenu. Ces flux ne lisaient que les photos d'un événement et ignoraient les fichiers d'un projet ; ils exploitent désormais les fichiers du projet (validés `APPROVED`/`FINAL_APPROVED` pour les liens « validées »/galerie approuvée, tous les non-brouillons pour « toutes »). Les liens déjà partagés fonctionnent sans avoir à les recréer.

## [v1.14.0] - 2026-07-05

### Ajouté

- **Espace STAR — agenda hebdomadaire des événements** (#418) : les STAR disposent d'une nouvelle entrée « Événements » présentant tous les événements de l'église de la semaine en cours (intitulé, date, horaire, type), avec navigation entre les semaines. Vue en lecture seule. Conçu en spec-driven (`specs/006-star-navigation-evenements/`).

### Modifié

- **Recentrage de la navigation STAR** (#418) : « Mes demandes » est désormais réservé aux profils de gestion (Admin, Super Admin, Secrétaire, Ministre, Responsable de département) et « Réservation de salles » est masqué pour le STAR « pur » (conservé pour les autres rôles). Un utilisateur cumulant STAR + rôle de gestion conserve l'ensemble.

### Corrigé

- **Navigation mobile** (#418) : le lien « Événements » de la barre inférieure pointait vers une page interdite pour les STAR ; sa destination est désormais conditionnelle.
- **Accès pastoral à « Mes demandes »** (#419) : suite au recentrage, les profils pastoraux avaient perdu l'accès au périmètre « Mes demandes » ; il est rétabli via `members:view` (lecture des membres accordée, écriture toujours refusée).

## [v1.13.3] - 2026-07-05

### Corrigé

- **Gestion des STAR multi-départements par les responsables et ministres** (#416) : les responsables de département et ministres recevaient des erreurs 403 lors de l'affectation/désaffectation de STAR appartenant aussi à d'autres départements. Le contrôle de périmètre s'appuyait sur le seul département principal du STAR, incohérent avec la liste (filtrée sur « au moins un département partagé »).
  - Un responsable/ministre peut désormais gérer un STAR dès qu'il partage au moins un département avec lui ; il n'agit que sur ses propres départements, les autres affiliations (dont un principal hors périmètre) restent intactes.
  - La suppression d'un STAR est réservée aux STAR entièrement dans le périmètre (supprimer efface toutes les affiliations).
  - Le sélecteur « département principal » reste cohérent même quand le vrai principal est hors périmètre.

## [v1.13.2] - 2026-07-04

### Corrigé

- **Vue planning personnelle — filtrage des lignes** (#414) : seuls les services EN_SERVICE et EN_SERVICE_DEBRIEF s'affichent ; les lignes INDISPONIBLE et non-assignées sont masquées.
- **Vue planning personnelle — département en gras** (#414) : le nom du département est affiché en `font-semibold` pour le distinguer de la date.
- **Vue planning personnelle — tâches affichées sur le mauvais département** (#414) : les tâches (ex. Zone A/B) apparaissaient sur des départements qui n'en avaient pas, car elles étaient indexées par `eventId` seul. Corrigé avec une clé composite `eventId_departmentId`.

## [v1.13.1] - 2026-07-04

### Corrigé

- **Import config — conflit de slug cross-instance** (#411) : lors d'un import cross-instance (ex. prod → recette), `church.create()` échouait avec `Unique constraint on churches_slug_key` si la church existait avec le même slug mais un ID différent. L'import recherche maintenant par slug en fallback et utilise l'ID effectif de la cible pour toute la transaction.
- **Import config — FK violation sur `memberUserLink`** (#412) : `link.churchId` (ID de l'instance source) était utilisé dans `memberUserLink.create/findFirst`, provoquant `Foreign key constraint violated on churchId`. Remplacé par `church.id` (ID effectif résolu en début de transaction).

## [v1.13.0] - 2026-07-04

### Ajouté

- **Sauvegarde partielle — export et restauration de la configuration** (#409)
  - Nouveau panneau sur `/admin/backups` : export JSON à la demande de la configuration structurelle (églises, ministères, départements, membres, liaisons utilisateurs)
  - Import avec résumé avant confirmation (counts, existence en cible) et 3 stratégies de fusion : SKIP (ignorer les doublons) / UPDATE (mettre à jour) / REPLACE (tout remplacer + suppression des orphelins)
  - Import transactionnel : une erreur annule toutes les modifications de la session
  - Rapport post-import détaillé (créés / mis à jour / ignorés / warnings FK)
  - Réservé aux Super Admin, journalisé en audit
  - Conçu en spec-driven (`specs/005-sauvegarde-partielle/`)

## [v1.12.0] - 2026-07-04

### Ajouté

- **Module emploi — missions freelance** (#407)
  - Troisième onglet "Freelance" sur `/jobs` avec deux sous-flux : missions à confier (donneur d'ordre → prestataire) et profils freelance disponibles (prestataire → donneur d'ordre)
  - Champs spécifiques : TJM (taux journalier) + taux horaire (deux champs distincts, texte libre), modalité (remote/hybride/présentiel), domaine/stack, durée, localisation
  - Statuts : `ACTIVE` / `FILLED` (mission pourvue) / `UNAVAILABLE` (freelance indisponible) / `ARCHIVED` (modération)
  - Notifications in-app fire-and-forget avec deux nouveaux flags d'abonnement (`wantFreelanceMissions`, `wantFreelanceProfiles`)
  - Modération admin/secrétaire via onglet dédié dans `/admin/jobs`
  - Conçu en spec-driven (`specs/004-emploi-missions-freelance/`)

- **Module emploi — profils de recherche d'emploi** (#406)
  - Deuxième onglet "En recherche" sur `/jobs` : les membres peuvent publier leur recherche d'emploi (CDI/CDD/Stage/Alternance)
  - Champs : titre, types de contrat (3 booleans), secteur, localisation, télétravail, disponibilité, description, contacts
  - Statuts : `ACTIVE` / `FOUND` (emploi trouvé) / `ARCHIVED` (modération)
  - Notification in-app aux abonnés (`wantSeekers`)
  - Conçu en spec-driven (`specs/003-emploi-profils-recherche/`)

## [v1.11.0] - 2026-07-04

### Ajouté

- **Onboarding — liaison compte/STAR par email (anti-doublon)** (#403)
  - Réconciliation par email à la connexion : les fiches non liées correspondant à l'email vérifié du compte sont proposées → liaison directe (rôle STAR) sur confirmation, sans validation admin (garde-fou serveur : égalité email, fiche non liée, cohérence église)
  - Parcours par nom fiabilisé : matching flou (tolérance aux fautes, tokens), candidats classés par pertinence avec badges « Forte » / « Correspondance possible »
  - Confirmation anti-doublon obligatoire avant de créer une nouvelle fiche, et garde-fou serveur si email/nom déjà présent dans l'église (à la création admin et à l'approbation)
  - Capture de l'email à la création d'une fiche membre
  - Conçu en spec-driven (specs/002-onboarding-liaison-email/), livré en 3 phases (#400, #401, #402)

## [v1.10.0] - 2026-07-03

### Ajouté

- **Collections média — option « toutes les photos »** (#398)
  - À la création d'une collection, choix binaire : « photos validées uniquement » (défaut, comportement inchangé) ou « toutes les photos » (intégralité, tous statuts)
  - Photos uniquement (les visuels/fichiers restent limités aux éléments approuvés) ; aucune mention de statut côté destinataire ; choix journalisé
  - Rétrocompatible : les collections existantes restent en « validées uniquement »
- **Environnement de recette (staging)** (#397)
  - Workflow GitHub Actions `Deploy Staging` à déclenchement manuel (`workflow_dispatch`) vers une VM dédiée
  - Guide `docs/staging.md` (provisionnement, Environment GitHub `staging`, garde-fous)
- **Workflow spec-driven development** (#396)
  - Slash commands `/specify`, `/plan`, `/tasks`, `/implement` + `specs/constitution.md` et templates

## [v1.9.2] - 2026-07-01

### Corrigé

- **Upload médias** : crash silencieux restant sur Node.js 22 (#394)
  - `sharp.toBuffer()` peut aussi retourner un Buffer backed par `SharedArrayBuffer`
  - Les sorties de `processImage()` (original JPEG + miniature WebP) sont maintenant wrappées avec `Buffer.from(new Uint8Array(...))` avant passage au AWS SDK

## [v1.9.1] - 2026-07-01

### Corrigé

- **Upload médias / pièces jointes** : crash SIGSEGV de libvips sur Node.js 22 (#392)
  - `File.arrayBuffer()` et les chunks du streaming S3 SDK peuvent retourner des `SharedArrayBuffer`
  - `Buffer.from(new Uint8Array(...))` force une copie vers `ArrayBuffer` ordinaire avant sharp
  - Fichiers corrigés : upload photos média, pièces jointes comptabilité, `downloadFile` S3

## [v1.9.0] - 2026-06-28

### Ajouté

- **Vues pastorale** : espace pastoral enrichi avec vues événements, comptes rendus et comptabilité (#386)
  - Toggle sidebar pastoral ↔ classique persistent via cookie (30 jours)
  - Bouton de switch dans le header, labels courts sur mobile (Classique / Pastorale)
  - Suppression de la section Administration redondante dans la sidebar pastorale
- **Comptabilité — statistiques financières** : KPIs dédiés (#384)
  - Montant total engagé, délai moyen de traitement, répartition par statut/type
  - Carte « Rejetées » dans le dashboard comptabilité

### Corrigé

- **Comptabilité** : soumission étendue aux profils MINISTER, ADMIN et pastoral (#385)
  - Fix type Prisma `departmentId ?? undefined` (Prisma v7)
  - Scope des demandes visibles corrigé pour les pasteurs
- **Comptabilité** : notification in-app à la création automatique d'une occurrence récurrente (#389)
- **Mobile** : scroll horizontal tableaux, menu messages et formulaire responsive (#387)
- **Mobile** : EventsClient — barre de filtres et boutons d'action cartes responsive (#388)

### Modifié

- **Refactoring MSDP** : logique métier extraite dans `msdp-service.ts` (#390)
  - `hasMsdpManagementAccess`, `computeMsdpTransitionData`, `notifyMsdpCounselorAssigned`
  - Notification in-app au conseiller MSDP à l'assignation (#357)

### Dépendances

- Mise à jour des dépendances npm (mineures et correctifs) (#378)
- `actions/checkout` 6.0.2 → 6.0.3 (#343)

## [v1.8.0] - 2026-06-14

### Ajouté

- **Module pastoral multi-église** : un pasteur peut désormais être rattaché à plusieurs églises et superviser des églises tierces (#379, #381)
  - `PastoralProfile` par église, supervision via `Church.supervisorProfileId`
  - `pastoralChurchIds[]` en session — inclut les églises directes et supervisées
  - ChurchSwitcher disponible pour les utilisateurs pastoral-only
  - Page `/pastoral/members` avec barre de recherche, alignée sur le ChurchSwitcher
  - Composant `SwitchChurchLink` pour changer d'église depuis les liens du dashboard pastoral

### Modifié

- **Navigation — clarté des sections** (#382)
  - Labels intégration renommés : Demandes→Intégration, Bergers→Bergers de famille, Parcours→Parcours d'intégration, Statistiques→Statistiques intégration
  - Nouvelle section « Gestion pastorale » (entre Événements et Opérations) regroupant les liens agenda pastoral
  - Section Ressources : suppression du lien « Publier une offre », renommage « Modérer » → « Modération offres »
  - Correction : "Vue agenda" ne reste plus actif en naviguant sur les sous-pages de l'agenda

- **Réorganisation menu** (#380)
  - 6 sections principales : Planning, Communauté, Événements, Opérations, Ressources, Configuration
  - Lien « Familles » intégré dans la section Communauté
  - Navigation mobile refactorisée (bottom nav + sheet drilldown)

## [v1.7.1] - 2026-06-12

### Corrigé

- **Navigation mobile** : liens "Service d'accueil" et "Emploi" absents ou mal surlignés (#376)
  - Ajout du lien "Service d'accueil" dans le sous-menu Événements mobile
  - Correction de la surbrillance sur `/admin/welcome-duty` (Événements actif, Configuration inactif)
  - Correction de la surbrillance sur `/admin/jobs` (Emploi actif, Configuration inactif)

## [v1.7.0] - 2026-06-12

### Ajouté

- **Module Emploi** : offres d'emploi, stages et alternances accessibles à tous les utilisateurs authentifiés (#374)
  - Publication directe d'offres avec titre, type, entreprise, lieu, description, durée, date limite, contact
  - Expiration automatique après la date limite (offre filtrée de la liste publique)
  - Modération (archivage / suppression) par les administrateurs et secrétaires via `/admin/jobs`
  - Abonnements aux notifications par type (Emploi / Stage / Alternance) et canal (in-app + email)
  - Préférences d'abonnement gérables depuis le profil utilisateur
  - Section "Emploi" dédiée dans la sidebar (Offres, Publier, Modérer)

## [v1.6.4] - 2026-06-11

### Ajouté

- **Comptabilité** : email de réception des nouvelles demandes à l'adresse comptabilité configurée par église (#371)
  - Récapitulatif complet : type, intitulé, montant, département, demandeur, description
  - Lien direct vers la demande pour traitement immédiat
  - Champ "Email comptabilité" configurable dans Administration > Églises

## [v1.6.3] - 2026-06-11

### Ajouté

- **Comptabilité** : emails de notification aux demandeurs à chaque étape du workflow — prise en charge, validation, rejet, annulation, remise (totale ou partielle avec mention du solde reporté) (#369)

## [v1.6.2] - 2026-06-11

### Corrigé

- **CI** : permissions `accounting:*` manquantes dans `permissions.ts` pour SUPER_ADMIN, ADMIN et DEPARTMENT_HEAD — causait un échec du test de parité (#367)
- **CI** : shim TypeScript `src/types/sharp.d.ts` pour corriger `TS7016` avec sharp 0.35.0 qui ne bundle plus ses types (#367)
- **Comptabilité** : MINISTER manquant dans la liste `accounting:view` du module (#367)

## [v1.6.1] - 2026-06-11

### Corrigé

- **Comptabilité** : `require()` dans `file-storage.ts` remplacé par `import()` dynamique — corrige l'erreur ESLint `no-require-imports` qui faisait échouer la CI (#365)

## [v1.6.0] - 2026-06-11

### Ajouté

- **Module Comptabilité** : gestion des demandes de remboursement et avances de budget (#362)
  - Soumission de demandes (note de frais, avance) avec description, montant et pièces jointes
  - Workflows de traitement : SUBMITTED → PROCESSING (priorité normale/urgente) → APPROVED → remise
  - Plan de paiement multi-tranches avec dates prévisionnelles
  - Remise partielle : saisie du montant versé, création automatique d'une tranche résiduelle
  - Gestion des pièces jointes : upload (JPEG/PNG/PDF, max 5 Mo), téléchargement, suppression
  - Stockage fichiers : S3/MinIO si configuré, sinon système de fichiers local
  - Rôle `ACCOUNTANT` (accounting:view + accounting:manage)
  - Accès en lecture (accounting:view) pour `MINISTER` et `DEPARTMENT_HEAD`
  - Demandes récurrentes via séries (hebdomadaire / mensuel)
  - Notifications à chaque étape du workflow

## [v1.5.9] - 2026-06-08

### Ajouté

- **Module intégration v2** : suivi complet des nouveaux venus et convertis (#358)
  - Formulaire public `/rejoindre` : case à cocher "Appel au salut", réorganisation des sections, texte soins pastoraux revu
  - Workflow MSDP : suivi des nouveaux convertis (SUBMITTED → ASSIGNED → CONTACTED → IN_FORMATION → COMPLETED / ABANDONED), assignation d'un conseiller, notes, accès scopé par rôle
  - Dossier Parcours (`PersonJourney`) : 4 jalons avec timestamps (famille, PCNC, service STAR, discipolat), déduplication par téléphone/email, création automatique à la soumission du formulaire
  - Page `/integration/parcours` : liste avec filtres "sans X jalon", barre de progression, toggle inline des jalons
  - KPIs MSDP dans les statistiques d'intégration : entonnoir, délais moyens, tendance mensuelle, taux de réalisation des jalons
  - Fonctions INTEGRATION et MSDP dans la page "Fonctions des départements"

## [v1.5.8] - 2026-06-07

### Corrigé

- Collections média : le téléchargement échouait pour les visiteurs non authentifiés — le middleware bloquait `/api/media/collection/` avec 401, alors que la sécurité est gérée par le token de partage (#355)

## [v1.5.7] - 2026-06-07

### Corrigé

- Administration : la fonction système "Intégration" était absente de la page "Fonctions des départements" — impossible d'assigner la fonction à un département, bloquant la visibilité de la section Intégration pour les membres de l'équipe (#353)

## [v1.5.6] - 2026-06-07

### Corrigé

- Collections média : l'URL générée utilisait l'origine interne (Traefik ne forward pas le header Host sur `/api/admin/`) au lieu de l'URL publique — `APP_URL` est maintenant utilisé comme base (#351)

## [v1.5.5] - 2026-06-07

### Corrigé

- Sélection des bergers : inclut désormais les utilisateurs ayant un lien membre validé pour l'église, pas seulement ceux avec un rôle Koinonia explicite

## [v1.5.4] - 2026-06-07

### Corrigé

- Liens de partage collection : l'URL utilisait `localhost` au lieu de l'URL publique — l'origine est maintenant extraite de la requête HTTP entrante
- Formulaire rejoindre (`/rejoindre/[churchSlug]`) : sur mobile, la sélection d'une suggestion d'adresse ne déclenchait pas la détection de famille — passage de `onMouseDown` à `onPointerDown` avec `e.preventDefault()` pour garantir l'ordre des événements touch/mouse
- Module intégration : lien vers le formulaire public non cliquable dans la bannière du dashboard — rendu en balise `<a>` avec ouverture dans un nouvel onglet
- Compatibilité `AUTH_URL` (NextAuth v5) : tous les endpoints générant des URLs (emails berger, rappels inactivité, crons) tombaient sur `localhost` faute de prendre en compte la variable `AUTH_URL`

## [v1.5.3] - 2026-06-07

### Corrigé

- Migration intégration familles : collation explicite `utf8mb4_unicode_ci` pour éviter l'erreur errno 150 sur MariaDB 10.11 (qui utilise `utf8mb4_uca1400_ai_ci` par défaut)

## [v1.5.2] - 2026-06-06

### Corrigé

- Navigation : les sections Intégration et Médias n'apparaissaient pas pour les super admins sans rôle église explicite (`isGlobalManager` ne prenait pas en compte `isSuperAdmin`)

## [v1.5.1] - 2026-06-06

### Corrigé

- Formulaire rejoindre une famille : refonte UX section adresse — guidage visuel explicite, icône loupe dans le champ, message d'aide adaptatif, suggestions avec icône pin, résultat famille plus proéminent, dropdown plafonné pour le mobile

## [v1.5.0] - 2026-06-06

### Ajouté

- Module **Intégration familles** : suivi complet du parcours d'intégration des nouveaux membres (#346)
- Formulaire public `/rejoindre/[churchSlug]` : autocomplétion d'adresse (api-adresse.data.gouv.fr) et suggestion de famille en temps réel par géolocalisation point-in-polygon
- Workflow de demandes en 5 étapes : `SUBMITTED → ASSIGNED → CONTACTED → WHATSAPP_ADDED → INTEGRATED` + `ABANDONED`
- Dashboard demandes avec filtres par statut, recherche plein texte, vue table et cartes mobiles
- Page détail demande : transitions de statut, affectation berger/famille, édition des informations, notes internes
- Séparation des rôles : membres intégration (assign, rouvrir) vs berger assigné (contacter, WhatsApp, intégrer, abandonner, éditer)
- Page gestion bergers `/integration/leaders` : affectation berger/co-berger par famille
- Dashboard statistiques `/integration/stats` : KPIs, entonnoir de progression, tendance mensuelle 12 mois, distributions
- Cron inactivité 7 jours : notifie le berger (ASSIGNED/CONTACTED) ou les managers (SUBMITTED) avec anti-doublon
- Bannière lien public avec bouton copier sur le dashboard
- Notification in-app et email au berger lors de l'affectation d'une demande

## [v1.4.8] - 2026-05-23

### Corrigé

- Permissions médias : l'équipe production peut désormais créer/supprimer les liens VALIDATOR et PREVALIDATOR (#339)
- Permissions médias : l'équipe production peut supprimer les événements médias (#339)
- Permissions médias : l'équipe production peut valider les photos et fichiers (APPROVED/REJECTED/FINAL_APPROVED) (#339)
- Suppression d'événements médias : utilisation du bon bucket S3 (media au lieu de backup) (#339)
- Sidebar : lien "Sauvegardes" visible uniquement pour les super admins (#339)

## [v1.4.7] - 2026-05-22

### Corrigé

- Projets médias : miniatures non affichées, suppression bloquée, liens de validation projet (#336)
- Validation projet : refonte UX (swipe, raccourcis clavier, vue mobile/desktop, commentaires obligatoires pour la révision)
- Validation projet : décomptes fichiers en attente incorrects dans la vue validateur
- Validation projet : statistiques incomplètes dans la vue projet (statuts APPROVED, PREVALIDATED, PREREJECTED manquants)
- Upload nouvelle version : miniature non régénérée (`thumbnailKey = originalKey`)

## [v1.4.6] - 2026-05-21

### Ajouté

- Système de notifications complet — in-app + email sur tous les flux métier (#334) :
  - Demandes (secrétariat, médias) : notif aux équipes à la soumission, notif au demandeur à l'approbation/refus
  - Agenda pastoral : notif aux qualificateurs à la soumission, notif au demandeur au refus (email), notif Protocole à la validation, notif au demandeur à la planification (email)
  - Planning STAR : notifications in-app à l'affectation, au retrait et au changement de statut
  - Rôles : notif à l'utilisateur lors d'une nouvelle attribution
  - Fichiers médias : notif au créateur du projet sur approbation, refus, révision demandée et validation finale
  - Cron rappels planning : email vers le compte utilisateur lié (fallback `member.email`) + notif in-app au STAR

## [v1.4.5] - 2026-05-18

### Corrigé

- Dashboards Secrétariat, Communication et Production Média : le contenu des annonces était tronqué à 3 lignes sans possibilité de lire la suite — ajout d'un toggle "Voir plus / Voir moins" cohérent avec la vue "Mes demandes" (#331)

## [v1.4.4] - 2026-05-18

### Corrigé

- Migration `20260518000000_member_user_link_multi_church` : ordre ADD/DROP corrigé — MariaDB refusait de supprimer l'index `memberId_key` tant que l'index composite n'existait pas pour satisfaire la contrainte FK (#329)

## [v1.4.3] - 2026-05-18

### Corrigé

- Liaison STAR multi-église : migration BDD manquante dans v1.4.2 — la contrainte `memberId @unique` n'était pas supprimée en production, empêchant le lien d'un même STAR dans plusieurs églises (#327)

## [v1.4.2] - 2026-05-18

### Corrigé

- Liaison STAR multi-église : un STAR ayant déjà un lien compte dans une église n'apparaissait pas dans l'autocomplete de recherche des autres églises — la contrainte `memberId @unique` sur `MemberUserLink` a été remplacée par `@@unique([memberId, churchId])` pour permettre un lien par église (#325)
- Page d'accès en attente (`/no-access`) : la détection de demande en attente n'était pas scopée par église, bloquant les nouveaux utilisateurs souhaitant rejoindre plusieurs églises simultanément (#325)

## [v1.4.1] - 2026-05-17

### Corrigé

- Administration : la fonction système `PROTOCOLE` était absente de la page "Fonctions des départements" — les admins ne pouvaient pas l'assigner à un département
- Administration : le rôle `AGENDA_QUALIFIER` (Qualificateur Agenda) était absent du sélecteur de rôles dans la gestion des utilisateurs
- Administration : suppression de la section "Fonctions personnalisées" dans la page Fonctions des départements (labels sans comportement applicatif)

## [v1.4.0] - 2026-05-17

### Ajouté

- Agenda pastoral : module complet Phase 1 — flux de qualification (PENDING → VALIDATED → SCHEDULED), dashboard Qualificateur, dashboard Protocole, calendrier agenda, saisie directe activités/RDV, vue hebdomadaire par profil pastoral
- Agenda pastoral : formulaire public de demande de RDV (`/agenda-public/[churchSlug]`) accessible sans compte avec protection Turnstile
- Agenda pastoral : formulaire interne (`/agenda/request`) aligné sur le formulaire public (mêmes sections, pré-remplissage statut STAR et département depuis le lien membre)
- Agenda pastoral : email de confirmation envoyé au demandeur lors de la soumission (formulaire public et interne)
- Agenda pastoral : profils pastoraux configurables depuis `/admin/pastoral-profiles`
- Agenda pastoral : permissions `agenda:view`, `agenda:manage`, `agenda:qualify` et rôle `AGENDA_QUALIFIER`

### Corrigé

- Sidebar / navigation mobile : détection active de "Demande de RDV pastoral" corrigée (s'ouvrait dans l'accordéon Agenda au lieu de Demandes)
- Navigation : ordre du menu harmonisé, "Membres" renommé en "STAR"
- Sécurité : scope enforcement sur `PATCH /users/[userId]/roles` (T10)
- CI : coverage gate avec seuils minimaux (T09)
- Lint : react-hooks/set-state-in-effect dans BackupsClient et DownloadView

### Dépendances

- Mise à jour minor+patch de 6 dépendances npm (#317)

## [v1.3.6] - 2026-05-13

### Corrigé

- Événements : retirer un département d'un événement causait une erreur FK en production — les plannings associés sont maintenant supprimés avant la suppression du lien événement-département
- Annonces : soumettre une annonce avec diffusion externe/interne quand le département cible n'était pas configuré créait une demande orpheline invisible — une erreur explicite est maintenant retournée

## [v1.3.5] - 2026-05-13

### Corrigé

- Demandes : le texte complet des annonces n'était pas affiché dans "Mes demandes" — ajout du contenu avec un toggle "Voir plus / Voir moins" pour les textes longs
- Planning : retirer un STAR d'un département supprime désormais automatiquement ses affectations futures dans ce département (plannings et tâches)

## [v1.3.4] - 2026-05-09

### Corrigé

- Planning mensuel et hebdomadaire : l'export PDF/PNG capturait le layout mobile (~350px) au lieu de la largeur portrait A4 (672px) — la capture force désormais 672px quelle que soit la taille du viewport

## [v1.3.3] - 2026-05-09

### Corrigé

- Vue STAR : l'export PDF/PNG capturait le layout mobile (2 colonnes) — la capture force désormais un rendu A4 paysage (1122px, 4 colonnes) quelle que soit la taille du viewport

## [v1.3.2] - 2026-05-02

### Corrigé

- Demandes d'accès : la section "Demandes refusées" et la modale d'approbation avec sélecteur de département (DEPARTMENT_HEAD/DEPUTY) sont maintenant disponibles dans `/admin/access` (elles n'étaient présentes que dans `/admin/members`)
- Multi-église : un STAR servant dans plusieurs églises ne pouvait pas soumettre une demande de lien pour une seconde église si une demande était déjà en attente pour la première — la vérification de doublon est maintenant scoped par église

## [v1.3.1] - 2026-05-02

### Corrigé

- Projets média : les thumbnails ne s'affichaient plus après un `refreshProject()` — les URLs signées S3 sont maintenant embarquées dans la réponse API et le composant les consomme dynamiquement
- Projets média : suppression d'un fichier maintenant possible depuis le panneau latéral (bouton poubelle + confirmation, visible avec le rôle `media:manage`)
- Demandes d'accès : le sélecteur de ministère/département dans `/no-access` et `/profile` affichait tous les ministères de toutes les églises — filtrage par église sélectionnée ajouté
- Demandes d'accès : l'approbation d'une demande DEPARTMENT_HEAD/DEPUTY pour un STAR existant échouait si le departmentId stocké appartenait à une autre église — l'admin peut maintenant corriger le département dans la modale d'approbation

### Ajouté

- Demandes d'accès : section repliable "Demandes refusées" (30 dernières) avec motif, date et bouton "↩ Reconsidérer" pour remettre une demande en attente
- Demandes d'accès : rôle demandé et notes visibles dans chaque carte de demande en attente

## [v1.3.0] - 2026-05-02

### Ajouté

- Demandes de visuels : indicateur d'urgence (⚡) et tri prioritaire dans le dashboard Production Média quand la deadline est dans moins de 48h
- Demandes de visuels : bandeau d'avertissement dans le formulaire si la deadline choisie est dans moins de 48h
- Dashboard Production Média : liaison d'une demande à un projet média existant ou nouveau à la prise en charge ; lien de téléchargement affiché si un token de partage est disponible sur le projet

## [v1.2.9] - 2026-05-02

### Corrigé

- Demandes : la soumission d'une demande de visuel échouait avec "Type de demande invalide : undefined" — le champ `type` n'était pas envoyé au serveur

## [v1.2.8] - 2026-05-01

### Amélioré

- Notifications : bottom sheet plein-largeur sur mobile (poignée, fermeture par tap backdrop ou bouton ✕, scroll sécurisé iPhone) — le dropdown desktop reste inchangé

## [v1.2.7] - 2026-05-01

### Corrigé

- Membres : la fusion de comptes échouait avec une violation de clé étrangère quand les deux membres avaient des doublons (planning, tâches, présences discipolat, relation disciple) — les doublons non migrés sont désormais supprimés avant la suppression du membre source

## [v1.2.6] - 2026-05-01

### Corrigé

- Membres : fusion de comptes échouait avec une contrainte unique quand les deux membres avaient déjà un planning pour le même événement/département
- MRBS : `computeMrbsLevel` ne prenait en compte qu'un seul rôle par utilisateur — les utilisateurs avec plusieurs rôles pouvaient avoir un niveau MRBS sous-estimé

## [v1.2.5] - 2026-04-30

### Corrigé

- Mobile : lien "Salles" (MRBS) absent du menu mobile — `mrbsUrl` et `mrbsAdminLink` n'étaient pas transmis au `MobileNavSheet`

## [v1.2.4] - 2026-04-30

### Corrigé

- MRBS : cookie de session posé sur le domaine parent (`.iccrennes.fr`) via `AUTH_COOKIE_DOMAIN` — nécessaire pour que `booking.iccrennes.fr` reçoive le cookie posé par `koinonia.iccrennes.fr`
- CI : mise à jour des actions GitHub vers Node.js 24 natif (`checkout` v6, `setup-node` v6, `upload-artifact` v7)

## [v1.2.3] - 2026-04-30

### Corrigé

- MRBS : suppression des logs de debug dans `/api/auth/mrbs/session`

## [v1.2.2] - 2026-04-29

### Corrigé

- MRBS : credentials BDD masqués dans les logs (`mysql://***:***@host/db` au lieu de l'URL complète)
- MRBS : log de debug `[mrbs/session]` pour diagnostiquer les problèmes de niveau (userId, churchId, level)

## [v1.2.1] - 2026-04-29

### Corrigé

- MRBS : résolution de session toujours nulle (niveau 0 pour tous) — le plugin PHP envoyait le token via header `X-Mrbs-Session-Token` mais l'API le lisait en query param `?token=`
- MRBS : ajout logs d'erreur sur `fetchMrbsUsers` pour diagnostiquer les problèmes de connexion BDD
- MRBS : rôle SECRETARY passe en niveau 2 (admin MRBS) pour cohérence avec ses droits Koinonia

## [v1.2.0] - 2026-04-29

### Ajouté

- Module MRBS (optionnel) : SSO entre Koinonia et MRBS (réservation de salles) — les utilisateurs connectés à Koinonia sont automatiquement reconnus dans MRBS via cookie partagé
- Module MRBS : mapping automatique des niveaux MRBS (0 lecture, 1 utilisateur, 2 admin) selon le rôle Koinonia
- Module MRBS : page d'administration `/admin/mrbs-links` pour lier les comptes MRBS aux comptes Koinonia (auto-détection par email, liaison manuelle)
- Module MRBS : endpoints API `/api/auth/mrbs/*` pour la résolution de session et la récupération des utilisateurs
- Module MRBS : lien "Salles" dans la sidebar pointant vers l'instance MRBS configurée
- Migration BDD : table `mrbs_user_links` pour les liaisons manuelles de comptes

## [v1.1.13] - 2026-04-29

### Corrigé

- Médias : création d'un lien "Téléchargement (toutes)" (`MEDIA_ALL`) échouait avec "Données invalides" — `MEDIA_ALL` était absent du schéma de validation côté API

## [v1.1.12] - 2026-04-29

### Ajouté

- Médias : droits d'upload pour la team Communication — les membres peuvent désormais uploader des photos dans les événements et projets média

## [v1.1.11] - 2026-04-29

### Ajouté

- Médias : token `MEDIA_ALL` — lien de téléchargement donnant accès à toutes les photos (validées et non validées), pour l'équipe de Laval
- Médias : lightbox plein écran dans la vue téléchargement — clic sur une miniature ouvre la photo HD avec navigation ←/→, sélection et téléchargement intégrés
- Médias : vue de validation iso mediaflow — flux card-swipe photo par photo avec swipe gauche/droite, raccourcis clavier (← X / → V / Espace), toast undo, barre de progression temps réel, stats en bas d'écran
- Médias : lightbox HD inline dans la validation — touche H / Entrée ou clic sur le bouton HD ouvre l'original avec chargement progressif et boutons valider/rejeter intégrés
- Médias : bouton "X en attente →" dans le header de validation pour sauter directement au prochain PENDING
- Médias : récap de validation revu — fond noir cohérent, 3 cartes stats (validées / en attente / rejetées), grille 5 colonnes, badge de statut par miniature, toggle thème clair/sombre
- Médias : accès en lecture aux événements et projets pour la team Communication (vue uniquement, sans upload ni gestion)

### Corrigé

- Auth : erreur `CallbackRouteError: unexpected "iss"` sur le callback Google OAuth — ajout de `trustHost: true` dans la config NextAuth pour les déploiements derrière reverse proxy (Traefik)
- Médias : les droits de la team Communication sont limités à la vue uniquement (`requireMediaUploadAccess` et `requireMediaManageAccess` restent réservés à PRODUCTION_MEDIA)

## [v1.1.10] - 2026-04-28

### Ajouté

- Médias : upload de photos via presigned URL S3 — le fichier transite directement du navigateur vers S3 sans passer par Next.js (endpoints `POST /photos/sign` + `POST /photos/confirm`)

### Corrigé

- Médias : les uploads de photos > 10MB échouaient toujours via les route handlers — ajout de `middlewareClientMaxBodySize: 100MB` dans next.config.ts (le précédent fix `serverActions.bodySizeLimit` ne couvrait pas les routes API transitant par le middleware)
- Médias : erreur de parsing FormData retourne désormais un 400 explicite au lieu d'une exception non gérée
- Emails : le digest planning échouait avec `self-signed certificate` sur un relay SMTP local (localhost:25) — ajout de l'option `ignoreTLS` (variable `SMTP_IGNORE_TLS=true`)

### Documentation

- `.env.example` : ajout de `SMTP_IGNORE_TLS` et `SMTP_TLS_REJECT_UNAUTHORIZED`

## [v1.1.9] - 2026-04-28

### Corrigé

- Médias : l'upload de photos ne bloque plus sur la limite de 10MB de Next.js (portée à 100MB dans next.config.ts)
- Médias : correction d'un bug critique — les uploads de photos authentifiés retournaient 400 silencieusement (clé FormData `"file"` → `"files"`, en accord avec le serveur)

## [v1.1.8] - 2026-04-26

### Ajouté

- STAR : fusion manuelle de deux membres quelconques depuis la page des doublons
  - Deux sélecteurs avec recherche par nom/email (exclusion croisée automatique)
  - Réutilise le flow de résolution de conflits existant (modal côte à côte, champ par champ)

### Documentation

- CLAUDE.md : ajout des sections Setup local, Workflow contributeur et Pièges connus pour faciliter l'onboarding de nouveaux développeurs

## [v1.1.7] - 2026-04-25

### Ajouté

- STAR : fusion de doublons avec résolution de conflits champ par champ
  - Détection automatique par nom normalisé et/ou email identique
  - Page `/admin/members/duplicates` : liste des groupes, modal côte à côte (source / cible), bouton ⇄ pour inverser
  - Résolution par champ : prénom, nom, email, téléphone
  - Choix du compte Google à conserver si les deux membres ont un lien
  - Fusion transactionnelle : Planning, TaskAssignment, Discipleship, DiscipleshipAttendance, MemberDepartment (déduplication automatique)
- STAR : assignation automatique du rôle STAR lors de l'approbation d'une demande de liaison (si aucun rôle existant dans l'église)
- STAR : endpoint bulk pour rétroactivement assigner le rôle STAR aux membres déjà liés sans accès

### Corrigé

- Cron : les erreurs d'envoi d'email (rappels et digest planning) affichent maintenant le message d'erreur réel dans les logs

## [v1.1.6] - 2026-04-24

### Corrigé

- Médias : les liens de partage s'affichent immédiatement après création ou suppression
- Médias : correction d'un bug silencieux où `refreshEvent()` pouvait écraser les données photos complètes

## [v1.1.5] - 2026-04-24

### Ajouté

- Médias : téléchargement ZIP des photos approuvées depuis la page de téléchargement
  - Bouton "Tout télécharger (.zip)" pour toutes les photos
  - Bouton "Télécharger (N)" pour la sélection en cours

## [v1.1.4] - 2026-04-24

### Corrigé

- Médias : la team PRODUCTION_MEDIA voit et peut créer tous les types de liens de partage (section absente auparavant)
- Médias : modale de confirmation avant suppression d'un événement
- Médias : modale de confirmation avant suppression d'un lien de partage

## [v1.1.3] - 2026-04-24

### Corrigé

- Médias : la team PRODUCTION_MEDIA peut désormais créer, voir et supprimer les tokens VALIDATOR/PREVALIDATOR (liens de validation)

## [v1.1.2] - 2026-04-23

### Corrigé

- Mobile : BottomNav ne se décale plus sur les pages larges (overflow-x: hidden sur html)
- Mobile : onglets "Accès & rôles" scrollables horizontalement sur petits écrans
- Mobile : MobileNavSheet s'affiche au-dessus du BottomNav (z-index corrigé)
- Mobile : footer visible au-dessus du BottomNav (padding-bottom ajouté)
- Médias : accès en lecture et upload limités aux STARs membres d'un département PRODUCTION_MEDIA (auparavant inaccessible)

## [v1.1.1] - 2026-04-23

### Corrigé

- Authentification : erreur `OAuthAccountNotLinked` pour les utilisateurs migrés depuis Mediaflow — liaison automatique du compte Google à l'utilisateur existant par email

## [v1.1.0] - 2026-04-23

### Ajouté

- Comptes rendus : statistiques Sainte Cène (supports utilisés/restants) dans l'onglet Statistiques et l'export Excel
- Comptes rendus : section Navette (H/F/Enfants/Total) dans la saisie, les statistiques et l'export Excel
- Médias : édition d'un événement média (renommage et liaison à un événement planning)
- Admin : UI de gestion des sauvegardes (liste, déclenchement manuel, restauration avec double confirmation)

### Mis à jour

- Dépendances npm (minor/patch) — next-auth beta.31

## [v1.0.0] - 2026-04-17

### Sécurité — audit pré-v1.0

- BLOCKER-1 : gestion des rôles restreinte à `events:manage` — MINISTER exclu, SECRETARY autorisé (décision documentée)
- BLOCKER-2 : `getUserDepartmentScope(session, churchId)` — filtrage par église pour corriger le bypass scope multi-tenant
- BLOCKER-3 : clés S3 upload re-dérivées server-side — `originalKey`/`thumbnailKey` client ignorés
- HIGH-1 : recherche utilisateur scopée à l'église (`churchRoles ∨ memberLinkRequests PENDING/APPROVED`) ; éligibilité vérifiée dans `member-user-links`
- HIGH-2 : machine d'état validation photo — transitions bloquées par type de token (PREVALIDATOR/VALIDATOR) ; correction d'erreur APPROVED ↔ REJECTED intentionnellement autorisée
- HIGH-1 : filtre `memberLinkRequests` restreint aux statuts PENDING/APPROVED
- P0-1 : tokens VALIDATOR/PREVALIDATOR réservés à `media:manage` ; masquage pour `media:view`
- P0-2 : scope département enforced sur GET et PUT planning
- P0-4 : séparation S3 backup/media — `deleteMediaFiles()` dédié
- P0-5 : XOR strict `mediaEventId ⊕ mediaProjectId` à l'upload
- P0-6 : `MediaSettings` tenant-scoped par `churchId` (migration `20260416000000`)
- P1-1 : email retiré du select `/users/search`
- P1-3 : `xlsx` remplacé par `exceljs` (HIGH CVE)
- P1-4 : `lint:boundaries` couvre `src/core src/modules src/app`
- Exceptions sécurité résiduelles documentées dans `docs/security-exceptions.md`

### Ajouté

- Navigation mobile : bottom sheet avec drill-down à deux niveaux (remplace le drawer latéral)
- Planning mobile : liste plate avec séparateurs de ministère (suppression des accordéons imbriqués)
- Suppression du bouton "Planning" de la bottom nav mobile
- Endpoint `GET /api/health` — statut, version, db, uptime
- PWA : manifest + service worker
- Export PDF planning et comptes rendus
- Notifications email rappels de service (J-3, J-1)
- Module Discipolat : relations, suivi présences, export Excel, stats
- Module Média : événements, projets, phases, tokens de validation
- Système de demandes unifié (`Request`) — annonces + demandes secrétariat
- Dashboard comptes rendus avec export Excel/PDF
- Gestion des accès (`/admin/access`) : MINISTER, DEPARTMENT_HEAD, REPORTER, STAR
- Liaison compte STAR (`MemberUserLink`, `MemberLinkRequest`)
- Calendrier événements, récurrence, duplication planning
- Vue planning STAR (`/planning`)
- Statistiques présences par membre et département
- Audit log (`AuditLog`)
- Rate limiting sur routes sensibles
- CI/CD GitHub Actions (typecheck, lint, boundaries, tests, version check)
- Déploiement Docker multi-stage + Traefik

### Tests

- 267 tests (38 fichiers) — couverture routes RBAC, multi-tenant, S3, machine d'état

## [v0.19.7] - 2026-04-12

### Sécurité

- Audit sécurité P0 : `DEMANDE_ACCES` — whitelist des rôles attribuables (MINISTER, DEPARTMENT_HEAD, DISCIPLE_MAKER, REPORTER) ; escalade vers SUPER_ADMIN/ADMIN/SECRETARY bloquée (#209)
- Audit sécurité P0 : `isSuperAdmin(email)` renommée en `isBootstrapSuperAdminEmail()` (non-exportée) — seul `session.user.isSuperAdmin` (DB-backed, révocable) est utilisé pour les contrôles d'accès API (#209)
- Audit sécurité P0 : routes `/api/churches`, `/api/admin/backups`, `/api/churches/onboard` migrent vers `requireSuperAdmin()` DB-backed (#209)
- Audit sécurité P0 : `member-link-requests` — validation cross-tenant sur `ministryId` et `departmentIds` lors de l'approbation (#209)
- Audit sécurité P1 : récurrence non plafonnée — `MAX_RECURRENCE_OCCURRENCES = 104` dans `events/route.ts` et `request-executor.ts` ; dates invalides rejetées par Zod (#209)
- Audit sécurité P1 : réponse API honnête — `recurrenceTruncated: true` et `maxOccurrences: 104` retournés si le plafond est atteint (#209)

### Corrigé

- Planning : les admins (SUPER_ADMIN, ADMIN, SECRETARY) peuvent modifier le planning après la date limite (#208)

### Qualité

- ESLint : règle `@typescript-eslint/no-unused-vars` avec `argsIgnorePattern/varsIgnorePattern: "^_"` (#209)
- `.gitignore` : exclusion de `coverage/` et `.codex` (#209)
- Dépendances : `npm audit fix` — defu, dompurify, hono, brace-expansion, next (#206)

## [v0.19.6] - 2026-04-06

### Corrigé

- Dashboard : sélecteur de mois utilisait l'heure UTC — le mois courant pouvait être décalé en début de mois pour les utilisateurs hors UTC (#204)

### Amélioré

- Guide utilisateur : ajout des features manquantes (stats planning, calendrier, profil, discipolat ×3, demandes ×5, journaux d'audit, fonctions départements) (#204)
- Guide utilisateur : correction des niveaux d'accès par rôle selon la matrice de permissions réelle (#204)
- Tour interactif : SECRETARY ajoutée au discipolat, étape "Annonces" → "Demandes", accents corrigés, contenus réécrits (#204)
- Docs : ajout `docs/guide-screenshots.md` — liste des 24 captures et procédure de publication (#204)

## [v0.19.5] - 2026-04-06

### Corrigé

- Sélecteur d'église : remplacement de `router.refresh()` par `window.location.reload()` pour garantir le rechargement sur tous les navigateurs (#202)
- Accès & rôles : les utilisateurs membres d'une autre église sont maintenant visibles pour l'attribution de rôles (#202)
- Discipolat : seuls SUPER_ADMIN, ADMIN et SECRETARY ont la vue globale — les autres rôles (DISCIPLE_MAKER, MINISTER, DEPARTMENT_HEAD) sont scopés à leurs propres disciples (#202)

## [v0.19.4] - 2026-04-05

### Corrigé

- Discipolat : filtre "Mes disciples" invisible pour les SuperAdmins liés à une fiche STAR (#198)
- Discipolat : filtre "Mes disciples" actif par défaut quand disponible (#199)

## [v0.19.3] - 2026-04-05

### Corrigé

- Discipolat : filtre "Mes disciples" invisible pour les admins/secrétaires liés à une fiche STAR (#196)

## [v0.19.2] - 2026-04-05

### Corrigé

- Cron : middleware proxy bloquait `POST /api/cron` (sans slash final) → 401
- Doc : port `3000` hardcodé remplacé par `${PORT:-3000}` dans les services systemd et crontab
- Doc : typo restauration backup — `MYSQL_PWD` doit précéder `mysql`, pas `gunzip`

## [v0.19.1] - 2026-04-04

### Documentation

- Explication du cookie de session (`__Secure-authjs.session-token` en prod, `authjs.session-token` en dev) pour les appels API restore via curl

## [v0.19.0] - 2026-04-04

### Ajouté

- Digest planning secrétariat : email récapitulatif horaire des modifications de planning, configurable via `Church.secretariatEmail` (Configuration > Église)
- Endpoint cron orchestrateur `POST /api/cron` : remplace `/api/cron/reminders`, gère rappels J-1/J-3 (1x/jour par église) et digest planning (horaire si changements)
- Template email HTML pour le digest planning (`buildPlanningDigestEmail`)

### Technique

- Migration : `Church.secretariatEmail`, `Church.reminderLastSentAt`, `Church.planningDigestLastSentAt`
- Timer systemd `koinonia-cron.timer` (hourly) remplace `koinonia-reminders.timer`
- Doc : configuration SMTP, timer systemd pour les rappels, migration vers le nouveau timer cron

## [v0.18.7] - 2026-04-01

### Documentation

- Mise à jour stack technique (Node.js 22, Next.js 16, Prisma 7) dans architecture.md et CLAUDE.md
- Endpoints statistiques explicités : formules de calcul, colonnes exports Excel, conventions sections (#184, #185)
- Guide utilisateur : flux onboarding multi-étapes et onglet Demandes admin
- production.md : Node.js 22+, `prisma.config.ts` dans l'artifact

## [v0.18.6] - 2026-04-01

### Corrigé

- Onboarding : rôles transverses (Faiseur de disciples, Reporter) masqués pour les utilisateurs STAR (#182)
- Onboarding : bouton "sans STAR" renommé en "Je souhaite accéder à l'application dans un autre rôle" (#182)

## [v0.18.5] - 2026-04-01

### Corrigé

- Utilisateurs avec une fiche STAR liée mais sans rôle d'église invisibles dans Configuration > Utilisateurs (#180)

## [v0.18.4] - 2026-04-01

### Corrigé

- Déploiement : inclusion de `prisma.config.ts` dans l'artifact pour que `prisma migrate deploy` trouve l'URL de la base de données (Prisma 7)

## [v0.18.3] - 2026-04-01

### Ajouté

- Onboarding multi-étapes : identité → correspondance STAR → département → rôle → confirmation
- Recherche de membre insensible à la casse et aux accents (NFD + `utf8mb4_unicode_ci`)
- Demande de rôle lors de l'inscription : membre, responsable, adjoint, ministre, faiseur de disciples, reporter
- Rôles transverses (Faiseur de disciples, Reporter) sans fiche STAR requise
- Champ notes libre pour préciser la demande
- Onglet "Demandes" dans l'admin avec détails enrichis (département, rôle demandé, notes)
- Création automatique des rôles à l'approbation de la demande

## [v0.18.2] - 2026-04-01

### Technique

- Upgrade Prisma 6 → 7 (driver adapter MariaDB, `prisma.config.ts`, client généré dans `src/generated/prisma/`)

## [v0.18.1] - 2026-04-01

### Technique

- Upgrade Node.js 20 → 22 (CI + `.nvmrc`)
- Upgrade Next.js 15 → 16 (`src/middleware.ts` → `src/proxy.ts`)

## [v0.18.0] - 2026-03-31

### Nouveautés

- Calendrier : vue multi-mois avec sélecteurs de période (jusqu'à 12 mois simultanés)
- Calendrier : export PDF (impression), téléchargement PNG et copie dans le presse-papiers
- Discipolat : toggle global « Tous / Mes disciples » persistant sur les 3 onglets (Relations, Appel, Statistiques) pour les admins/secrétaires qui sont aussi FD

### Correctifs

- Tâches : erreur 400 lors de l'affectation à un membre dont le statut avait changé entre deux sessions

## [v0.17.5] - 2026-03-31

### Correctifs

- Pages `/admin/events/[eventId]` et `/admin/events/[eventId]/report` : `notFound()` au lieu de `ApiError(404)` quand l'eventId est invalide (corrige l'erreur 500 en production)

## [v0.17.4] - 2026-03-31

### Correctifs

- Cascade FK manquante lors de la suppression d'événements en lot : supprime désormais `DiscipleshipAttendance`, `EventReport`, `TaskAssignment` et `AnnouncementEvent` avant `event.deleteMany`

## [v0.17.3] - 2026-03-28

### Améliorations

- Gestion des membres : vue cartes responsive (1/2/3 colonnes), filtres persistants, tri alphabétique, sélection groupée

## [v0.17.2] - 2026-03-28

### Nouveautés

- Statistiques : sélection de période personnalisée (champs Du / Au) en plus des périodes prédéfinies (1, 3, 6, 12, 24 mois)

### Correctifs

- Saisie planning : l'EventSelector n'affiche plus que les événements auxquels le département est programmé
- Admin événements : refonte UX — tri ascendant, filtres persistants, édition de la récurrence, vue carte, gestion des séries

## [v0.17.1] - 2026-03-28

### Correctifs

- Lint CI : remplacement du `useMemo([], [])` par un `useState` lazy initializer dans `EventSelector`

## [v0.17.0] - 2026-03-28

### Nouveautés

- Vue hebdomadaire : affichage des tâches par STAR (pills colorées), aligné sur la vue mensuelle
- Sélection d'événement en deux temps : select mois → select événement avec auto-sélection
- Types d'événement standardisés : Culte (violet), Prière (orange), Réunion (bleu), Formation (rouge), Autre (vert) — badge coloré partout
- Lien Statistiques transmet le département courant pour pré-sélection directe

### Améliorations

- Vue hebdomadaire et mensuelle : carte élargie (`max-w-2xl`), noms STAR en gras
- Vue hebdomadaire : zone notice conditionnelle, bouton "Ajouter" dans la section membres, boutons d'action exclus des captures
- Vue hebdomadaire : bouton Supprimer pour les notices existantes
- Navigation dashboard : renommage des boutons — Saisie, Vue semaine, Vue mois
- Admin événements : saisie du type via select à la place d'un champ texte libre

### Correctifs

- Calendrier : correction du décalage des événements du dimanche (bug timezone UTC vs local)

## [v0.16.1] - 2026-03-28

### Améliorations

- Vue hebdomadaire : design aligné sur la vue mensuelle (header violet, cartes avec bloc date, notices intégrées par département)
- Vue hebdomadaire : ajout des boutons export — copier image, télécharger PNG, export PDF
- Vue hebdomadaire : bouton "Semaine" ajouté dans la navigation principale du dashboard

## [v0.16.0] - 2026-03-28

### Nouveautés

- Notice de service par département : les responsables peuvent rédiger une notice affichée sur la nouvelle vue planning hebdomadaire (#150)
- Nouvelle vue "Semaine" dans le dashboard : navigation semaine par semaine, événements groupés par jour, notices éditables inline

### Correctifs

- Artifact de déploiement : inclusion complète de `node_modules` — fin des erreurs de dépendances transitives Prisma manquantes (#155)

### Dépendances

- Bump actions/checkout 4.2.2 → 4.3.1 (#148)
- Bump actions/setup-node 4.1.0 → 4.4.0 (#147)
- Bump appleboy/ssh-action 1.0.3 → 1.2.5 (#146)
- Bump dépendances npm mineures/patch (#149)

## [v0.15.5] - 2026-03-28

### Améliorations

- Message WhatsApp du compte rendu reformaté : zéro émoji, en-têtes en gras, structure lisible centrée sur les informations (#151)

## [v0.15.4] - 2026-03-28

### Correctifs

- Inclut tout `node_modules/@prisma/*` dans l'artifact (fix complet après `@prisma/engines` seul ne suffisait pas — `@prisma/debug`, `@prisma/internals` etc. sont aussi requis par le CLI)

## [v0.15.3] - 2026-03-28

### Correctifs

- Inclut `@prisma/engines` dans l'artifact de déploiement pour corriger `Cannot find module '@prisma/engines'` lors de `prisma migrate deploy`

## [v0.15.2] - 2026-03-28

### Documentation

- Ajoute `SECURITY.md` : politique de divulgation responsable, périmètre, contact et délais de traitement

## [v0.15.1] - 2026-03-28

### Sécurité

- Restreint l'accès au détail des demandes internes (`GET /api/requests/[id]`) aux seuls propriétaires, membres du département assigné et gestionnaires (#132)
- Restreint l'accès au détail des annonces (`GET /api/announcements/[id]`) aux seuls propriétaires et gestionnaires (#133)
- Enforce le scope rôles : `MINISTER` requiert un ministère, `DEPARTMENT_HEAD` requiert au moins un département (#134/#135)
- Valide les références `departmentId`/`ministryId` cross-tenant dans `createDemand` ; utilise le payload fusionné effectif lors d'une approbation (#136)
- Supprime la journalisation du stderr mysqldump/mysql (risque d'exposition SQL) (#137)
- Chiffrement SSE-AES256 sur les uploads de backup S3 (#138)
- Supprime `scripts/deploy.sh` (build depuis les sources en production, contourne le CI) ; aligne `docs/production.md` sur le déploiement artifact-only (#139)
- Documente la limite single-instance du rate-limit et l'hypothèse proxy (#140)
- Échappe le HTML dans les emails de rappel ; masque les adresses email dans les logs d'échec SMTP (#142)

### Tests

- Ajoute test `ZodError → HTTP 400` dans `api-utils.test.ts` (#141)
- Ajoute tests de scope rôles (MINISTER, DEPARTMENT_HEAD, cross-church, escalade) (#141)

## [v0.15.0] - 2026-03-27

### Sécurité

- **Validation cross-tenant** : les demandes exécutables, annonces et routes de planification valident désormais que toutes les références (departmentIds, eventIds, ministryId) appartiennent au même `churchId` (#117, #118, #119)
- **Gestion des rôles** : scoping du périmètre de département par église dans les vérifications d'autorisation (#119)
- **Erreurs de validation** : les erreurs Zod retournent désormais 400 avec détails par champ au lieu de 500 (#121)
- **Logs sanitisés** : suppression des stack traces et données sensibles dans les logs d'erreur (#125)
- **Tokens OAuth** : confirmé non exposés dans la session client (#128)

### CI/CD

- Déploiement conditionné au succès complet du CI (`workflow_run`) (#122)
- Actions GitHub épinglées à des SHA immuables (supply chain) (#123)
- Build immutable en CI (Next.js standalone), déploiement sans build sur le serveur (#124)

### Configuration

- Docker : port MariaDB bindé sur `127.0.0.1` uniquement (#129)
- `.env.example` : placeholders explicitement non utilisables (#129)
- Documentation systemd hardening et sécurité bucket S3 (#127, #129)

### Tests

- +29 tests sur les routes sensibles : cron backup/reminders, admin backups/restore, requests, announcements (105 → 134 tests) (#126)

## [v0.14.1] - 2026-03-26

### Modifie

- **Vue STAR en service** : header indigo apaisé, fond clair, départements actifs uniquement, départements vides regroupés en ligne compacte
- **Planning mensuel** : badges rôle en outline inline après le nom, badge Debrief en violet plein, tâches rendues individuellement

## [v0.14.0] - 2026-03-26

### Nouveautes

- **Vue STAR en service redessinée** : header bicolore (violet + jaune), grille violet, badges Debrief/Remplaçant, optimisée pour export paysage WhatsApp (#116)
- **Planning mensuel redessiné** : blocs date proéminents, header violet, badges tâches et debrief, export image/PDF pour WhatsApp (#115)
- **Demande ajout événement enrichie** : sélection des départements, récurrence hebdomadaire, offset deadline (#116)
- **Demande modification événement** : champs type, date et deadline ajoutés (#116)
- **Demande modification planning** : réécriture en gestion des départements en service (#116)

## [v0.13.0] - 2026-03-25

### Nouveautes

- **Système de demandes unifié** : formulaire unique pour soumettre annonces et demandes au secrétariat (#105)
- **Nouveaux types de demandes** : ajout/modification/annulation d'événement, modification de planning, demande d'accès (#105)
- **Exécution automatique** : les demandes approuvées sont exécutées automatiquement (création d'événement, modification de planning, attribution de rôle) (#105)
- **Fonctions de département personnalisées** : les admins peuvent créer et supprimer des fonctions en plus des fonctions système (#105)

### Modifie

- Migration `ServiceRequest` → `Request` (modèle unifié avec payload JSON) (#105)
- Migration `DepartmentFunction` enum → `String?` (fonctions flexibles) (#105)
- Sidebar : section "Annonces" renommée "Demandes" avec nouvelles routes (#105)
- Pages annonces absorbées dans le système de demandes unifié (#105)

### Corrige

- Connexion super admin au premier démarrage (pas d'église configurée) (#105)
- Sélecteur "Dimanches de diffusion" restauré dans le formulaire d'annonce (#105)
- Attribution des rôles transverses (Admin, Secrétaire, Faiseur de Disciples) depuis la page Accès & rôles (#112)
- Migration Prisma idempotente pour production (tables existantes via db push) (#105)

## [v0.12.6] - 2026-03-24

### Corrections

- Deploy : ajout de `prisma generate` manquant dans le workflow de déploiement — corrige le crash de création d'événements après migration N-N (#102)

## [v0.12.5] - 2026-03-23

### Corrections

- Accès : les nouveaux utilisateurs sans rôle apparaissent dans la page "Accès & rôles" (#101)

## [v0.12.4] - 2026-03-23

### Nouveautés

- Discipolat : gestion complète pour admins et secrétariat — accès à toutes les lignées, modification du FD actuel et du premier FD (#100)
- Discipolat : le secrétariat obtient la permission `discipleship:manage`
- Discipolat : filtre "Mes disciples" pour les admins/secrétaires cumulant le rôle FD
- Discipolat : un admin/secrétaire avec le rôle FD conserve la vue admin complète

## [v0.12.3] - 2026-03-23

### Corrections

- TypeScript : correction des erreurs de lint après la migration N-N membres/départements (#99)
- Remplacement de toutes les références `member.department` par `member.departments` dans les routes API et composants
- Mise à jour des mocks de tests pour refléter le nouveau schéma N-N

## [v0.12.2] - 2026-03-22

### Corrections

- Mobile : touch targets agrandis sur la sidebar, les tabs et les boutons d'action
- Mobile : labels bottom nav passés de 10px à 11px, padding bas ajusté
- Mobile : grilles stats responsive (présence, intégration) sur les comptes rendus
- Mobile : export Excel layout vertical avec inputs pleine largeur
- Mobile : modales de la page Accès en bottom-sheet
- Mobile : titres d'annonces tronqués (line-clamp)
- Mobile : vue cartes pour les tables Relations et Statistiques du discipolat
- Mobile : sélecteur de période discipolat en layout vertical

## [v0.12.1] - 2026-03-22

### Documentation

- Tour guide : ajout des étapes Membres, Annonces, Discipolat, Comptes rendus
- Tour guide : visibilité par rôle (REPORTER voit les CR, DISCIPLE_MAKER voit le discipolat)
- Tour guide : renommage Administration→Configuration, Départements→Planning
- Guide utilisateur : description enrichie des comptes rendus (orateur, export Excel)
- API docs : champs speaker/messageTitle + endpoint export Excel
- Database docs : colonnes speaker et messageTitle sur event_reports
- Roadmap : items export Excel et champs orateur/titre cochés

## [v0.12.0] - 2026-03-22

### Ajouts

- Export Excel des statistiques hebdomadaires des cultes avec sélection de période
- Champs orateur et titre du message dans les comptes rendus d'événements
- Endpoint API `GET /api/events/reports/export` avec protection contre l'injection de formules Excel

## [v0.11.3] - 2026-03-22

### Sécurité

- Routes unitaires membres/départements : validation cross-tenant sur departmentId et ministryId cibles
- Comptes rendus : validation des departmentIds de section contre l'église de l'événement
- Duplication de planning : vérification que l'événement cible appartient à la même église
- Discipolat PATCH : enforcement du scope DISCIPLE_MAKER + validation cross-tenant du nouveau FD
- Discipolat POST : validation de tous les memberIds (disciple, FD, firstMaker) contre l'église
- Suppression membre : cascade complète incluant discipleship (unitaire et bulk)
- Middleware : exception /api/cron/* pour authentification par bearer token

### Tests

- 25 nouveaux tests de sécurité multi-tenant (105 total)
- Couverture : bulk ops, routes unitaires, discipolat, rapports, duplication planning

## [v0.11.2] - 2026-03-22

### Sécurité

- Bulk PATCH destination : validation que les champs churchId/ministryId/departmentId cibles appartiennent à la même église (ministères, départements, membres)
- Planning PUT : vérification que tous les memberIds appartiennent au département cible
- Service requests POST : validation des références departmentId et ministryId contre l'église spécifiée
- Service requests PATCH : application stricte du owner read-only (blocage de toute modification, pas seulement le statut)

## [v0.11.1] - 2026-03-22

### Sécurité

- Cohérence cross-tenant event↔département : vérification que le département appartient à la même église que l'événement (planning GET/PUT, event-departments POST/DELETE)
- Opérations bulk : validation que TOUS les IDs appartiennent à la même église (events, departments, members, ministries PATCH)
- Suppression de rôles privilégiés : blocage pour les non-super-admins (SUPER_ADMIN, ADMIN, SECRETARY)
- Service-requests canManage : scope du calcul de permissions à l'église demandée
- Bypass deadline planning : scope de la vérification des rôles à l'église de l'événement

## [v0.11.0] - 2026-03-22

### Sécurité

- Autorisation multi-tenant scopée par église sur toutes les routes API (requireChurchPermission + resolveChurchId)
- Server components scopés à l'église active via getCurrentChurchId (19 pages)
- Rate limiting activé sur les routes d'authentification et de mutation (3 presets : AUTH, MUTATION, SENSITIVE)
- Tests de sécurité : 36 tests couvrant l'isolation multi-tenant, le rate limiting, et le rejet cross-tenant

### Ajouté

- Audit logging systématique sur tous les endpoints de mutation (~50 opérations, 25 fichiers)
- Standardisation des actions d'audit : CREATE, UPDATE, DELETE
- churchId ajouté aux logs d'audit du planning

### Corrigé

- Suppression d'événements : résolution de la contrainte FK en supprimant les enregistrements dépendants dans l'ordre correct
- Routes discipolat : migration de prisma.auditLog.create direct vers le helper logAudit

## [v0.10.0] - 2026-03-21

### Modifié

- Renommage de l'application PlanningCenter en **Koinonia** (grec : communion, partage)
- Repo GitHub renommé en `iccbretagne/koinonia`
- Mise à jour de tous les fichiers : package.json, metadata, UI, PWA, emails, déploiement, documentation
- Utilisateur système et dossier de déploiement renommés (`planning` → `koinonia`)
- README réécrit pour refléter la vision élargie de l'application

## [v0.9.0] - 2026-03-21

### Ajouté

- Module Discipolat :
  - Rôle `DISCIPLE_MAKER` avec permissions `discipleship:view`, `discipleship:manage`, `discipleship:export`
  - Modèles `Discipleship` et `DiscipleshipAttendance` (schéma Prisma)
  - Champ `trackedForDiscipleship` sur les événements
  - API REST : `/api/discipleships` (CRUD), `/api/discipleships/attendance` (appel), `/api/discipleships/stats`, `/api/discipleships/export` (Excel)
  - Tableau de bord `/admin/discipleship` avec 3 onglets : Relations, Appel, Statistiques
  - Section "Discipolat" dans la sidebar, visible uniquement aux utilisateurs ayant `discipleship:view`
  - Onglet Appel : sélection d'événement (mois glissant, tri chronologique, sélection automatique sur l'événement le plus proche), présences groupées par FD, sauvegarde via PUT
  - Export Excel : feuille statistiques + feuille détail présences
- Comptes rendus d'événements :
  - Modèles `EventReport` et `EventReportSection` (schéma Prisma)
  - Flags `reportEnabled` et `statsEnabled` sur les événements
  - API REST : `/api/events/[eventId]/report` (GET/PUT)
  - Page de saisie `/admin/events/[eventId]/report` avec sauvegarde auto (debounce)
  - Statistiques par département (Accueil, Intégration, Sainte-Cène) avec champs configurables
  - Tableau de bord `/admin/reports` avec liste et onglet statistiques agrégées par mois
- Rôle `REPORTER` :
  - Permissions `events:view`, `reports:view`, `reports:edit`
  - Accès en lecture/écriture aux comptes rendus sans droits d'administration
  - Toggle d'attribution dans la page Accès & rôles
- Page Accès & rôles (`/admin/access`) :
  - Onglet "Rôles" : attribution des ministres et responsables de département (principal/adjoint via `isDeputy`)
  - Onglet "Comptes rendus" : toggle REPORTER par utilisateur
  - Remplacement du bouton "Ajouter un rôle" de la page Utilisateurs
- Réorganisation du menu sidebar :
  - 6 sections : Planning, Événements (Liste, Calendrier, Gestion, CR), Membres, Annonces, Discipolat, Configuration
  - Visibilité conditionnelle par permissions (REPORTER ne voit pas Planning)
  - BottomNav mobile adapté (Planning, Événements, Membres)
- Configuration événement : toggle "Suivre les présences pour le discipolat" sur la page de détail
- Configuration événement : toggles "Compte rendu" et "Statistiques" sur la page de détail
- Bouton "Configurer" (renommé depuis "Dep. service") sur la liste des événements admin
- Modale contextuelle par action (remplace la checkbox série globale)
- Export des comptes rendus :
  - Export PDF (jsPDF) avec stats par département, pagination et footer auteur
  - Copie message WhatsApp formaté (gras, emojis, stats typées par département)
- Filtres sur la liste des comptes rendus : mois, type d'événement, statut, recherche textuelle

### Amélioré

- Boutons Retour en haut/bas de la page CR, cohérence couleurs charte ICC
- Liaison compte utilisateur / membre STAR désormais indépendante de l'attribution de rôle
- Interface admin membres : colonne "Compte" et bouton "Lier" pour liaison directe sans flux de demande
- Page profil `/profile` : visualisation et demande de liaison STAR pour l'utilisateur connecté
- Recherche membres et utilisateurs insensible à la casse
- Guide utilisateur : ajout de l'onglet REPORTER avec matrice d'accès

### Corrigé

- Guards de permission manquants sur `/admin/audit-logs` et `/admin/churches/onboard`
- Permission `reports:edit` séparée de `reports:view` pour sécuriser l'écriture des CR

## [v0.8.1] - 2026-03-18

### Corrigé

- Motif de refus (`reviewNotes`) désormais visible par le demandeur dans "Mes annonces"
- `tsconfig.tsbuildinfo` désindexé de git (était déjà dans `.gitignore`)

### Amélioré

- ESLint configuré (`eslint-config-next`) avec script `npm run lint`
- TypeScript : activation `noUnusedLocals` + `noUnusedParameters`
- `PlanningGrid` : états d'erreur visibles (`fetchError` / `saveError`) en remplacement des `console.error` silencieux
- CI : `npm run lint` ajouté dans le pipeline
- Dépendances : `@types/node` 25.3.5 → 25.5.0, `vitest` + `@vitest/coverage-v8` 4.0.18 → 4.1.0

## [v0.8.0] - 2026-03-18

### Ajouté

- Module Annonces et Demandes de service :
  - Soumission d'annonces par les référents (`/announcements/new`) avec canaux Interne et/ou Externe
  - Génération automatique de `ServiceRequest` en transaction lors de la soumission (DIFFUSION_INTERNE, RESEAUX_SOCIAUX, VISUEL)
  - Dashboards opérationnels dédiés : Secrétariat (`/secretariat/announcements`), Production Média (`/media/requests`), Communication (`/communication/requests`)
  - Demandes de visuels standalone (`/media/requests/new`)
  - Configuration des fonctions départementales (`/admin/departments/functions`)
  - Badge de notification dans la sidebar pour les demandes en attente
  - Lien parent-enfant `parentRequestId` entre demande VISUEL et son canal (DIFFUSION_INTERNE ou RESEAUX_SOCIAUX)
  - Bouton "Annuler" dans "Mes annonces" : le demandeur peut annuler ses propres annonces

### Corrigé

- Annulation en cascade niveau 1 : annuler une `Announcement` annule automatiquement toutes ses `ServiceRequest` liées
- Annulation en cascade niveau 2 : refuser une demande `DIFFUSION_INTERNE` ou `RESEAUX_SOCIAUX` annule automatiquement la demande `VISUEL` enfant liée
- Synchronisation automatique du statut de l'annonce quand une SR parente change de statut (EN_COURS / TRAITEE / ANNULEE)

### Amélioré

- Statuts des demandes de service : badges colorés (amber/blue/green/gray) à la place de simples icônes
- Formulaire annonce : champ "Source" renommé en "Département demandeur"

## [v0.7.4] - 2026-03-07

### Corrigé

- Mobile : boutons de la page Utilisateurs qui débordaient hors du viewport (flex-wrap)
- Mobile : derniers items de la sidebar masqués par la BottomNav (padding-bottom)

### Documentation

- Ajout de la section Webcron dans docs/production.md (crontab et service externe)
- Ajout de CRON_SECRET dans .env.example et la checklist de production
- Roadmap mise à jour (guide utilisateur et déploiement production cochés)

## [v0.7.3] - 2026-03-06

### Ajouté

- Guide : zoom plein écran au clic sur les captures d'écran (modale avec fond sombre)

### Corrigé

- Tour guide : correction du bouton "Terminer" qui ne désactivait pas le tour au premier clic

## [v0.7.2] - 2026-03-06

### Amélioré

- Checkbox série : bandeau violet avec icône de récurrence pour meilleure visibilité

## [v0.7.1] - 2026-03-06

### Corrigé

- Ajout migration manquante pour la colonne `hasSeenTour` (tour guide)

## [v0.7.0] - 2026-03-06

### Ajouté

- Sidebar : départements groupés par ministère (accordéon imbriqué)
- Tour guide interactif (GuidedTour) avec étapes contextuelles
- API user preferences pour persister l'état du tour guide
- Attributs data-tour sur les composants pour le guidage

### Amélioré

- EventSelector, BottomNav, NotificationBell : améliorations responsive
- Planning route : optimisation des requêtes
- Suppression de ScreenshotPlaceholder (remplacé par images réelles)

## [v0.6.0] - 2026-03-06

### Ajouté

- Page Guide des fonctionnalités par rôle (`/guide`) avec onglets, badges d'accès et captures
- Conteneur images 16:9 (`aspect-video` + `object-contain`) sans déformation
- Descriptions d'actions pour chaque fonctionnalité du guide
- Filtrage par rôle : masquage des fonctionnalités inaccessibles
- Déploiement automatisé via SSH sur push de tag v* (workflow CD)
- Déclenchement manuel du workflow deploy
- Script de déploiement manuel `scripts/deploy.sh`

### Corrigé

- Symlink `.env` forcé lors du déploiement
- Utilisation de `prisma migrate deploy` en production

## [v0.5.0] - 2026-03-04

### Ajouté

- Modification en série des événements récurrents : modal de choix (cet événement / toute la série)
- Propagation de l'heure et du type à toute la série avec gestion du changement d'heure (DST)
- Délai de planification intelligent : sélecteur de délai (6h à 7j) avec pré-remplissage automatique
- Calcul de deadline relative par occurrence lors de la création et modification en série
- Tâches permanentes par département avec affectation par événement
- Filtres événements : recherche textuelle, filtre par mois (défaut : mois courant)
- Infrastructure de tests Vitest avec couverture V8
- Tests unitaires : permissions RBAC (10 tests), helpers API (9 tests)
- Tests API : departments (9 tests), events (8 tests), planning (8 tests)
- Mocks réutilisables pour Prisma et sessions d'authentification
- Migrations Prisma : migration baseline `0_init` (remplace `db push`)
- Scripts npm : `test`, `test:watch`, `test:coverage`, `db:migrate`, `db:migrate:deploy`, `db:reset`
- CI GitHub Actions : exécution des tests après le typecheck

### Amélioré

- Champ date des événements en datetime-local (date + heure)
- Affichage date+heure dans le tableau des événements
- Correction du décalage timezone (UTC vs heure locale) dans les formulaires
- Variants Button (edit, info) et corrections DataTable
- Documentation base de données : workflow migrations dev/production
- Roadmap : items responsive (R1-R4) marqués comme implémentés

### Corrigé

- Variable inutilisée dans cron/reminders (finding CodeQL)

## [v0.4.0] - 2026-03-03

### Ajouté

- Événements récurrents : création hebdomadaire/bi-hebdomadaire/mensuelle avec gestion par série
- Date/heure limite de planification : échéance par événement, lecture seule après échéance
- Duplication d'un planning d'un événement vers un autre
- Tâches/affectations par département (TaskPanel dans la grille planning)
- Vue calendrier des événements avec grille mensuelle interactive
- Historique des modifications (audit log) avec page admin dédiée
- Notifications in-app avec cloche, badge et polling (marquer tout comme lu)
- Notifications email (rappels J-3, J-1) via nodemailer et route cron
- Super Admin global (`isSuperAdmin` sur User) avec bypass permissions
- Onboarding nouvelle église (formulaire admin avec invitation)
- Statistiques par département : taux de présence, services par membre, graphiques recharts
- Filtre par mois dans le sélecteur d'événements
- Sélecteur de mois direct dans la vue planning mensuelle
- Export PDF du planning mensuel
- Rate limiting sur les API routes
- Logs structurés avec pino
- PWA : manifest, service worker (network-first), installation mobile
- Responsive mobile R3 : vues métier adaptées (cartes, grilles)

### Amélioré

- Calendrier et date pickers harmonisés avec le thème ICC (accent-color violet, en-têtes colorés, hover/today)
- Inputs date/month/select alignés sur le design system (border-2, rounded-lg, shadow-sm, focus ring violet)
- Navigation mois avec icônes SVG et boutons tactiles (min 44x44px)
- Sidebar : section Événements avec sous-menu Liste + Calendrier

## [v0.3.1] - 2026-03-01

### Ajouté

- Changement de ministère lors de l'édition d'un département (Select ministère + validation scope)

## [v0.3.0] - 2026-03-01

### Ajouté

- Permission `departments:manage` pour le rôle MINISTER (gestion des départements de son ministère)
- Chargement du `ministryId` dans la session utilisateur
- Scoping des départements par ministère pour les Ministres (page admin + API)
- Vérification du scope ministère dans les API departments (POST/PATCH/PUT/DELETE)
- Icône bulle de discussion pour le statut EN_SERVICE_DEBRIEF

### Corrigé

- Contraste EN_SERVICE_DEBRIEF : couleur jaune remplacée par violet (PlanningGrid, MonthlyPlanningView, StarView)
- Couleurs jaunes remplacées par violet dans la vue STAR événement
- Overflow de la liste départements sur la page admin événement (scroll vertical)

## [v0.2.1] - 2026-03-01

### Corrigé

- Bus error au build : import dynamique de `cookies` dans `getCurrentChurchId()` (évite le chargement de `next/headers` au niveau module)

## [v0.2.0] - 2026-03-01

### Ajouté

- Bootstrap SUPER_ADMIN : les utilisateurs déclarés dans `SUPER_ADMIN_EMAILS` peuvent créer la première église sans rôle préalable
- Auto-promotion : création d'une église assigne automatiquement tous les SUPER_ADMIN existants
- Sélecteur d'église : dropdown dans le header pour les utilisateurs multi-églises, persistance via cookie
- Helper `isSuperAdmin()` pour vérifier le statut Super Admin par email
- Helper `getCurrentChurchId()` pour résoudre l'église active (cookie avec fallback)
- Endpoint POST `/api/current-church` pour changer d'église courante
- Composant `ChurchSwitcher` (dropdown masqué si une seule église)
- Auto-génération du slug d'église depuis le nom (avec possibilité de modification manuelle)

## [v0.1.0] - 2026-02-28

### Ajouté

- Schéma Prisma complet : églises, utilisateurs, rôles, ministères, départements, membres, événements, plannings
- Authentification Google OAuth via NextAuth v5
- Système RBAC avec 5 rôles et matrice de permissions
- Dashboard de planning avec grille interactive et auto-save
- Vue mensuelle du planning
- Sidebar unifiée avec 3 sections accordion (Départements, Événements, Administration)
- Interface admin : CRUD églises, utilisateurs, ministères, départements, membres, événements
- API REST complète avec validation Zod
- Middleware de protection des routes
- Seed de données ICC Rennes (7 ministères, départements, membres, événements)
- Architecture multi-tenant par église
- Composants UI : Button, Input, Select, Modal, DataTable, BulkActionBar
- Export PDF des plannings
- Page événements avec sélecteur et vue par département
- Auto-promotion Super Admin par email (`SUPER_ADMIN_EMAILS`)
- Affectation ministère/départements aux rôles MINISTER et DEPARTMENT_HEAD depuis l'interface admin
- Composant `CheckboxGroup` pour la sélection multiple de départements
- Endpoint PATCH `/api/users/[userId]/roles` pour modifier les affectations
- Badges enrichis affichant le ministère/départements associés avec bouton d'édition
- Helper `requireAnyPermission()` pour vérifier plusieurs permissions
- Helper `getUserDepartmentScope()` pour le filtrage par département selon le rôle
- Permission `members:manage` accordée aux rôles MINISTER et DEPARTMENT_HEAD
- CI GitHub Actions : typecheck et validation de version sur tags
- Dependabot : mises à jour hebdomadaires npm et GitHub Actions (minor/patch uniquement)
- Affichage de la version dans le footer (depuis `package.json`)
- Script `typecheck` dans package.json
- Guide de déploiement production (Debian, Traefik, systemd)

### Corrigé

- Cascade de suppression des rôles avec départements associés (FK constraint MySQL)
- Permissions des liens sidebar admin (alignées avec les permissions des pages)
