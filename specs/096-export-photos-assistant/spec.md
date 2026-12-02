# Spec — Export de photos piloté par un assistant IA

- **Numéro** : 096
- **Statut** : En revue (clarifications intégrées)
- **Créée le** : 2026-12-01
- **Branche suggérée** : `feat/export-photos-assistant`

> ⚠️ Cette spec décrit **QUOI** et **POURQUOI** — jamais **COMMENT**.
> Aucun nom de table, de librairie, d'endpoint ou de composant ici. Le technique va dans `plan.md`.

## Contexte & problème

La spec 095 permet à une personne habilitée de confier à son assistant IA l'**import** des photos
retouchées de son PC ou du NAS vers un événement médias de Koinonia. Un ticket est ouvert par
l'assistant, puis un script fourni par Koinonia envoie les fichiers.

Le chemin inverse n'existe pas. Certaines photos n'existent **que** dans Koinonia, par exemple
celles envoyées depuis le navigateur ou les « Photos de la Pasteure Armelle ». Pour les réutiliser
(montage vidéo, archive NAS, rétrospective), il faut aujourd'hui les télécharger à la main depuis
l'écran, par sélection, puis les ranger. L'assistant ne peut pas les récupérer, et il ne doit pas
pouvoir le faire **à travers la conversation**.

Cas réel : le montage de la rétrospective des 5 ans (13 décembre 2026) a besoin des photos des
cultes de novembre 2026 et des « Photos de la Pasteure Armelle ». Elles doivent rejoindre le NAS,
dans le dossier de l'événement (`…\Photos\2026\AAAA-MM-JJ Événement\2_ORIGINAUX`).

On veut le **symétrique de l'import** : l'assistant ouvre un **ticket d'export** pour un événement
médias, et le script lancé sur le PC de la personne **télécharge** les photos validées dans le
dossier choisi. Les fichiers ne passent jamais par la conversation.

## Utilisateurs concernés

Les droits sont **ceux qui permettent aujourd'hui de voir et de télécharger les photos** de
l'événement, évalués dans l'église de l'événement. L'assistant n'ouvre aucun droit nouveau.

| Qui | Ouvrir un ticket d'export |
|---|---|
| Super Admin, Admin, Secrétaire | Oui |
| Membre de l'équipe Photos, Production Média ou Communication | Oui |
| Ministre d'un ministère qui porte l'une de ces équipes | Oui |
| Personne ayant reçu un **accès nominatif** à la Galerie, en cours de validité | Oui : cet accès permet déjà de télécharger |
| Ministre, Resp. département, STAR, Faiseur de Disciples, Reporter et autres rôles sans l'un des accès ci-dessus | Non |

Il faut aussi que l'assistant IA soit activé pour l'église et que la personne ait autorisé les
actions à sa connexion, comme pour les autres actions confirmées.

La **révocation** d'un ticket est ouverte à son auteur et à l'administration de l'église.

## Comportement attendu

### Scénario principal : récupérer les photos d'un culte sur le NAS

1. Une personne de l'équipe Photos demande à son assistant : « Récupère les photos du culte du
   9 novembre dans le dossier `2026-11-09 Culte de célébration\2_ORIGINAUX` du NAS. »
2. L'assistant consulte les événements médias. Pour chacun, il voit le nombre de photos
   **validées**, donc **exportables**.
3. L'assistant **propose d'ouvrir un ticket d'export** pour cet événement. Le résumé indique :
   - l'événement ;
   - le nombre de photos validées qui seront exportées et leur taille totale estimée ;
   - la durée de validité du ticket ;
   - le rappel que les fichiers ne passent pas par la conversation.

   Rien n'est encore ouvert.
4. La personne donne son accord. Koinonia revérifie ses droits, puis ouvre le ticket. Le ticket,
   l'adresse du script et la commande exacte (simulation puis envoi réel) sont montrés **une seule
   fois**.
5. La personne télécharge le script et le lance **en simulation**. Le script affiche ce qu'il
   écrirait (nom de chaque fichier), ce qui est déjà présent dans le dossier, et n'écrit rien.
6. Elle relance avec l'option d'application. Le script télécharge les photos en parallèle,
   directement depuis le stockage de Koinonia. Il vérifie chaque fichier reçu et l'écrit dans le
   dossier sous son **nom d'origine**.
7. À la fin, le script affiche un bilan (écrites, déjà présentes, en erreur) et laisse un journal à
   côté du dossier.
8. À tout moment, l'assistant peut donner l'**état du ticket** (actif, expiré, épuisé, révoqué) et
   les compteurs de l'export, sans jamais montrer le ticket ni la liste des fichiers.

### Scénarios alternatifs / cas limites

- **Reprise** : si l'export est interrompu (coupure, fermeture), relancer la même commande
  reprend là où il s'était arrêté. Une photo déjà présente à l'identique dans le dossier est
  sautée, et aucune relance ne crée de doublon.
- **Deux photos de même nom** : le script garde la première sous son nom d'origine et ajoute
  `-2`, `-3`… aux suivantes.
- **Fichier existant différent** : un fichier déjà présent sous ce nom mais différent n'est
  **jamais écrasé**. La photo est écrite sous un nom suffixé.
- **Nom invalide sous Windows** (caractères interdits, nom réservé, espaces ou points finaux) : il
  est nettoyé, sans perdre les accents.
- **Photo refusée ou remise en attente** entre l'ouverture du ticket et son téléchargement : elle
  n'est **pas** exportée, puisque seule compte la validation au moment du téléchargement.
- **Photo ajoutée et validée** pendant la vie du ticket : elle est exportée si le plafond le
  permet.
- **Événement sans photo validée** : l'assistant le dit à l'aperçu, et la confirmation refuse
  l'ouverture.
- **Données changées entre l'aperçu et la confirmation** (événement supprimé, nombre de photos
  validées différent) : la confirmation est refusée et l'assistant doit refaire l'aperçu.
- **Plafond atteint** : au-delà du nombre maximal de photos du ticket, le script s'arrête
  proprement. Télécharger de nouveau une photo déjà servie par ce ticket (reprise) ne compte pas.
- **Ticket expiré, révoqué ou droits retirés** pendant un export : le script s'arrête au fichier
  suivant, avec un message clair. Les fichiers déjà écrits restent.
- **Ticket d'import utilisé pour exporter, ou ticket d'export utilisé pour importer** : refusé.
- **Ticket d'une autre église, ou événement d'une autre église** : refusé, sans rien révéler de
  l'existence de l'événement.
- **Révocation** : depuis l'assistant (aperçu puis confirmation) ou depuis la page de
  l'événement, dans une section « Exports par l'assistant » placée à côté des imports.
- **Fichier reçu altéré** (taille ou empreinte différente de ce qu'annonce Koinonia) : il n'est
  pas gardé, et il est noté en erreur dans le journal.
- **Chemins avec accents ou espaces insécables** (par exemple « Photos iCloud ») : ils sont pris
  en charge.

## Critères d'acceptation

### Assistant

- [ ] L'assistant voit, pour chaque événement médias, le nombre de photos validées
  exportables, sans aucun fichier.
- [ ] Ouvrir un ticket d'export se fait en aperçu puis confirmation. L'aperçu donne l'événement,
  le nombre de photos, la taille estimée et l'expiration, et ne crée rien.
- [ ] La confirmation est refusée si les droits ont été retirés ou si les données ont changé
  depuis l'aperçu.
- [ ] Le ticket est montré une seule fois, avec la commande exacte et l'adresse du script. Aucune
  autre réponse ne le montre.
- [ ] Les réponses de l'assistant ne contiennent jamais la liste des photos ni une adresse de
  téléchargement : seulement des compteurs.
- [ ] Une personne sans droit de voir les photos de l'événement ne se voit pas proposer l'outil,
  et l'appel direct est refusé.

### Ticket

- [ ] Un ticket ne vaut que pour l'export des photos d'**un** événement, dans l'église de cet
  événement.
- [ ] Il expire après une durée courte (même durée que l'import) et porte un plafond de photos
  (même valeur que l'import).
- [ ] Seule une empreinte du ticket est conservée, et le ticket ne peut pas être montré de nouveau.
- [ ] Les droits de l'auteur, l'activation de l'assistant pour l'église et la connexion de
  l'assistant sont revérifiés à **chaque** appel du script.
- [ ] Un ticket d'export est refusé par l'import, et inversement.
- [ ] Le ticket n'est accepté que dans un en-tête, jamais dans une adresse, et le nombre d'appels
  est limité.

### Photos

- [ ] Seules les photos **validées** au moment du téléchargement sont servies, dans leur version
  d'origine stockée. Les photos en attente ou refusées ne le sont jamais.
- [ ] Une photo d'un autre événement est refusée.
- [ ] Les adresses de téléchargement sont à durée très courte.
- [ ] Le plafond compte les photos distinctes servies : une reprise ne le consomme pas.

### Script

- [ ] Il fonctionne sous Windows PowerShell 5.1 et PowerShell 7, sans installation.
- [ ] Il fait une simulation par défaut et n'écrit que sur option explicite.
- [ ] Le ticket est lu dans une variable d'environnement ou par saisie masquée, et n'est jamais
  écrit, affiché ni journalisé.
- [ ] Il garde les noms d'origine (nettoyés pour Windows, collisions suffixées), n'écrase jamais
  un fichier différent et vérifie chaque fichier reçu.
- [ ] Une relance n'écrit aucun doublon, et les photos déjà présentes sont comptées comme telles.
- [ ] Il laisse un journal (fichier, statut, motif) et affiche un bilan.
- [ ] Il s'arrête proprement et clairement sur un ticket expiré, révoqué, épuisé ou sur des droits
  retirés.

### Suivi, révocation et traçabilité

- [ ] La page de l'événement montre les exports en cours (auteur, expiration, photos servies),
  avec la révocation pour l'auteur et l'administration de l'église.
- [ ] L'ouverture, la révocation et le bilan de fin de chaque export sont tracés dans l'historique
  (qui, quel événement, combien), sans le contenu.
- [ ] Les noms de fichiers du suivi sont effacés 30 jours après la fin du ticket.

### Documentation

- [ ] Le guide de l'assistant et le guide utilisateur expliquent l'export, et la documentation
  technique est à jour.

### Recette (koinonia-recette)

- [ ] L'export de l'événement « TEST import MCP – Camp des STAR » (13 photos) dans un dossier vide
  produit 13 fichiers et un journal complet.
- [ ] Une relance donne 13 « déjà présentes » et aucun fichier en double.
- [ ] Après le refus d'une photo dans Koinonia, un export dans un dossier vide donne 12 fichiers.
- [ ] Révoquer le ticket pendant un export arrête le script proprement, avec un message clair.

## Hors périmètre

- Les **visuels** de Production Média, les fichiers autres que des photos d'événement et l'export
  d'une sélection de la Galerie (évolution ultérieure).
- L'export des photos en attente ou refusées, et des miniatures.
- Un fichier d'archive unique (zip) préparé par Koinonia.
- La modification ou la suppression de photos par l'assistant.
- La synchronisation automatique ou planifiée avec le NAS.
- Un script pour macOS ou Linux.
- L'export de plusieurs événements avec un seul ticket : l'assistant ouvre un ticket par
  événement.

## Questions ouvertes

- **Tranché (2026-12-01)** : l'export d'une **sélection de la Galerie** (photos et visuels de
  plusieurs événements) est hors de cette spec. Ce sera une évolution ultérieure, avec sa propre
  spec.
- Faut-il un script distinct pour l'export ou un mode du script d'import ? C'est un choix
  technique, tranché au plan. Le besoin est qu'un bénévole comprenne la commande sans ambiguïté.
