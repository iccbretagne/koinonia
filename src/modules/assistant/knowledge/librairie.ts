import type { Audience, KnowledgeEntry } from "./types";
import { paths } from "@/lib/paths";

/**
 * Librairie (spec 097). Audiences par **capacité** (`bookshop*`, résolues par `getBookshopAccess`,
 * équipe du département Librairie comprise) et **jamais de refus** (`otherwise`) : à qui n'a
 * aucun accès, la librairie n'existe pas, l'assistant ne la révèle pas plus que les écrans (404).
 */
const ANY: Audience = { predicates: ["bookshopView", "bookshopSell", "bookshopManage", "bookshopTreasury", "bookshopOrder"] };
const VIEW: Audience = { predicates: ["bookshopView"] };
const SELL: Audience = { predicates: ["bookshopSell"] };
const MANAGE: Audience = { predicates: ["bookshopManage"] };
const TREASURY: Audience = { predicates: ["bookshopTreasury"] };
const ORDER: Audience = { predicates: ["bookshopOrder", "bookshopManage"] };

const LIB = paths.bookshop();

export const LIBRAIRIE: readonly KnowledgeEntry[] = [
  {
    key: "KB-LIB",
    kind: "howto",
    title: "Se repérer dans la librairie",
    questions: [
      "Où est la librairie ?",
      "ouvrir la librairie",
      "passer d'un écran à l'autre dans la librairie",
      "revenir à l'accueil de la librairie",
      "où est la caisse de la librairie",
    ],
    answer:
      "La librairie est dans l'espace « Ressources » › « Librairie ». Plus court : la carte « Librairie » de l'Accueil (état de la caisse et ce qui attend une action), ou la recherche (⌘K ou Ctrl K) en tapant « caisse », « scanner » ou « catalogue ». L'accueil de la librairie montre une carte par écran auquel vous avez droit. Une fois dans un écran, les onglets du haut mènent aux autres ; « ‹ Librairie » (sur ordinateur) ou la flèche de la barre du haut (sur téléphone) ramène à l'accueil. La caisse s'ouvre en plein écran : « Quitter » en sort.",
    href: LIB,
    hrefLabel: "Librairie",
    audience: ANY,
    screens: [LIB],
    module: "bookshop",
  },
  {
    key: "KB-LIB-REPRISE",
    kind: "howto",
    title: "La librairie est en reprise depuis eLib",
    questions: [
      "Je ne peux rien saisir dans la librairie",
      "reprise depuis eLib en cours",
      "pourquoi la caisse est indisponible",
      "quand pourra-t-on vendre dans Koinonia",
      "boutons grisés librairie",
    ],
    answer:
      "Tant que le bandeau « Reprise depuis eLib en cours » est affiché, la librairie se consulte pour vérifier la reprise, mais rien ne s'y saisit : caisse, scanner et boutons d'ajout sont indisponibles et la vitrine n'est pas ouverte au public. Continuez à vendre dans eLib. Le bandeau indique les points à corriger dans eLib ; une fois la bascule prononcée, tout s'ouvre et eLib s'arrête.",
    href: LIB,
    hrefLabel: "Librairie",
    audience: ANY,
    screens: [LIB],
    module: "bookshop",
  },
  {
    key: "KB-LIB-VENDRE",
    kind: "howto",
    title: "Vendre à la caisse de la librairie",
    questions: [
      "Comment vendre un livre ?",
      "ouvrir la caisse de la librairie",
      "encaisser un client",
      "fond de caisse",
      "payer en plusieurs fois espèces et carte",
    ],
    answer:
      "Dans « Caisse » : si aucune session n'est ouverte, « Ouvrir la caisse » avec le fond de caisse (l'événement est facultatif). Scannez le livre ou cherchez-le (F2), ajustez quantités et remises, puis « Encaisser (F9) » : un ou plusieurs moyens de paiement, la monnaie à rendre s'affiche, puis « Valider la vente ». Genre, tranche d'âge et « STAR » de l'acheteur sont facultatifs et sans nom. Chaque bénévole vend sous son propre compte.",
    href: paths.bookshop.caisse(),
    hrefLabel: "Caisse",
    audience: SELL,
    screens: [paths.bookshop.caisse()],
    module: "bookshop",
  },
  {
    key: "KB-LIB-VENDEUR",
    kind: "howto",
    title: "Changer de vendeur à la caisse",
    questions: [
      "Changer de vendeur",
      "passer la caisse à un autre bénévole",
      "vendre sous mon nom sur le PC de la librairie",
      "un autre bénévole prend la caisse",
    ],
    answer:
      "À la caisse, « Changer de vendeur » vous déconnecte et ramène à la caisse : le bénévole suivant se connecte avec son propre compte et vend sous son nom, dans la même session ouverte.",
    href: paths.bookshop.caisse(),
    hrefLabel: "Caisse",
    audience: SELL,
    screens: [paths.bookshop.caisse()],
    module: "bookshop",
  },
  {
    key: "KB-LIB-CLOTURE",
    kind: "howto",
    title: "Clôturer la caisse de la librairie",
    questions: [
      "Clôturer la caisse",
      "fermer la caisse en fin de journée",
      "compter les espèces de la librairie",
      "écart de caisse",
      "valider la journée de la librairie",
    ],
    answer:
      "À la caisse, « Clôturer la caisse » : saisissez les espèces comptées ; s'il y a un écart avec les espèces attendues, un motif est demandé. Ensuite, un responsable relit la session dans « Ventes » et « Valider la journée ».",
    href: paths.bookshop.caisse(),
    hrefLabel: "Caisse",
    audience: SELL,
    screens: [paths.bookshop.caisse(), paths.bookshop.ventes()],
    module: "bookshop",
  },
  {
    key: "KB-LIB-AVOIR",
    kind: "howto",
    title: "Corriger une vente (avoir)",
    questions: [
      "Annuler une vente",
      "je me suis trompé à la caisse",
      "rembourser un livre",
      "faire un avoir",
      "client rend un livre",
    ],
    answer:
      "Une vente ne se modifie pas : on la corrige par un avoir. Dans « Ventes », ouvrez la session, puis « Avoir » sur la vente : indiquez la quantité rendue de chaque livre, le remboursement et un motif, puis « Enregistrer l'avoir ». Les livres reviennent en stock aux mêmes origines. Un avoir se fait pendant qu'une session de caisse est ouverte : l'équipe sur les ventes de cette session, un responsable aussi sur une vente plus ancienne.",
    href: paths.bookshop.ventes(),
    hrefLabel: "Ventes",
    audience: SELL,
    screens: [paths.bookshop.ventes(), paths.bookshop.caisse()],
    module: "bookshop",
  },
  {
    key: "KB-LIB-LIVRE",
    kind: "howto",
    title: "Ajouter un livre au catalogue",
    questions: [
      "Ajouter un livre",
      "créer une fiche livre",
      "nouveau livre dans le catalogue",
      "chercher un livre par ISBN",
      "créer un pack de livres",
      "retirer un livre du catalogue",
    ],
    answer:
      "Dans « Catalogue », « Ajouter un livre » : saisissez ou scannez l'ISBN puis « Chercher » ; les boutiques d'éditeurs déclarées dans « Paramètres », Google Books et Open Library proposent titre, auteur, prix et couverture, que vous vérifiez avant d'enregistrer. Un pack regroupe plusieurs livres vendus ensemble. Un livre qui n'est plus vendu se retire du catalogue, il n'est jamais supprimé.",
    href: paths.bookshop.catalogue(),
    hrefLabel: "Catalogue",
    audience: MANAGE,
    screens: [paths.bookshop.catalogue()],
    module: "bookshop",
  },
  {
    key: "KB-LIB-COMPLETER",
    kind: "howto",
    title: "Trouver les fiches livres à compléter",
    questions: [
      "Livres sans couverture",
      "fiches à compléter",
      "livres sans ISBN",
      "livres sans résumé",
      "voir le catalogue en couvertures",
      "livres à 0 euro",
    ],
    answer:
      "Dans « Catalogue », le filtre « Complétude » › « À compléter » regroupe les fiches sans ISBN, sans couverture, sans auteur ni éditeur, sans résumé ou à 0 € (chaque manque a aussi son propre filtre, comme « Stock faible »). La vue « Couvertures » repère d'un coup d'œil les livres sans image ; « Tableau » trie par titre, thème, prix ou stock. La fiche du livre liste ce qui manque ; seuls les responsables la modifient.",
    href: paths.bookshop.catalogue(),
    hrefLabel: "Catalogue",
    audience: VIEW,
    screens: [paths.bookshop.catalogue()],
    module: "bookshop",
  },
  {
    key: "KB-LIB-RECEPTION",
    kind: "howto",
    title: "Réceptionner des livres",
    questions: [
      "Enregistrer une livraison de livres",
      "réception de livres",
      "ajouter du stock",
      "livres reçus de l'éditeur",
      "dépôt-vente reçu",
      "lot de réception",
      "lien Metanoia d'une réception",
    ],
    answer:
      "Dans « Stock », onglet « Réceptions », « Nouveau lot » : un nom, l'origine (fonds propre ou dépôt-vente), la date, puis chaque livre reçu avec sa quantité et son coût, et la référence ou le lien de la pièce Metanoia. « Détail » permet ensuite de compléter le nom, la note et le lien. La part due à un dépôt-vente est figée à la réception. Une réception ne se modifie plus : une erreur se corrige par un ajustement. Sur téléphone, le mode « Réception » du « Scanner » fait la même chose en scannant.",
    href: paths.bookshop.stock(),
    hrefLabel: "Stock",
    audience: SELL,
    screens: [paths.bookshop.stock(), paths.bookshop.scanner()],
    module: "bookshop",
  },
  {
    key: "KB-LIB-AJUSTEMENT",
    kind: "howto",
    title: "Corriger le stock ou faire l'inventaire",
    questions: [
      "Corriger le stock d'un livre",
      "livre abîmé ou perdu",
      "faire l'inventaire de la librairie",
      "le stock est faux",
      "don d'un livre",
    ],
    answer:
      "Dans « Stock », onglet « Ajustements » : « Déclarer un ajustement » (livre, origine, sens, quantité et motif : casse, perte, don, inventaire, correction), ou l'onglet « Inventaire » pour saisir ce que vous avez compté. Ceux de l'équipe sont envoyés en relecture à un responsable ; ceux d'un responsable s'appliquent aussitôt. Le stock ne devient jamais négatif.",
    href: paths.bookshop.stock(),
    hrefLabel: "Stock",
    audience: SELL,
    screens: [paths.bookshop.stock()],
    module: "bookshop",
  },
  {
    key: "KB-LIB-SCANNER",
    kind: "howto",
    title: "Scanner les livres avec le téléphone",
    questions: [
      "Scanner un code-barres avec mon téléphone",
      "utiliser le téléphone comme douchette",
      "envoyer un panier à la caisse",
      "voir le stock d'un livre en scannant",
    ],
    answer:
      "Ouvrez « Scanner » sur votre téléphone (connecté à votre compte) et autorisez l'appareil photo. Mode « Panier » : chaque livre scanné s'ajoute, puis « Envoyer à la caisse » ; à la caisse, « Paniers du téléphone » › Prendre. Mode « Stock » : le stock du livre par origine. Mode « Réception » : origine et quantité reçues. Sans caméra, saisissez le code.",
    href: paths.bookshop.scanner(),
    hrefLabel: "Scanner",
    audience: SELL,
    screens: [paths.bookshop.scanner(), paths.bookshop.caisse()],
    module: "bookshop",
  },
  {
    key: "KB-LIB-RESERVATION",
    kind: "howto",
    title: "Prendre et remettre une réservation de livres",
    questions: [
      "Réserver un livre pour un fidèle",
      "un client veut réserver un livre",
      "prévenir le client que son livre est arrivé",
      "remettre une réservation",
      "réservations de la vitrine",
    ],
    answer:
      "Dans « Réservations », « Nouvelle réservation » : nom du client, email ou téléphone, livres. Les réservations faites sur la vitrine arrivent dans la même liste. Une réservation ne bloque pas le stock : « À commander » signale un livre manquant. Quand c'est prêt, « Disponible — prévenir par email » (ou « Marquer disponible (appeler) » sans email), puis « Remettre à la caisse » : la caisse s'ouvre avec le panier et la vente clôt la réservation.",
    href: paths.bookshop.reservations(),
    hrefLabel: "Réservations",
    audience: SELL,
    screens: [paths.bookshop.reservations()],
    module: "bookshop",
  },
  {
    key: "KB-LIB-VITRINE",
    kind: "howto",
    title: "Ouvrir la vitrine en ligne de la librairie",
    questions: [
      "Activer la vitrine de la librairie",
      "mettre le catalogue en ligne",
      "lien de la librairie pour les fidèles",
      "voir la vitrine comme un client",
      "texte d'accueil de la vitrine",
    ],
    answer:
      "Dans « Réservations », activez « Vitrine en ligne », rédigez le « Texte d'accueil » et enregistrez ; « Ouvrir la vitrine » (ou « Voir la vitrine » sur l'accueil de la librairie) donne l'adresse à partager. Les fidèles y cherchent par titre, auteur ou thème (rayons), en « Mosaïque » ou en « Liste », ouvrent la fiche d'un livre et réservent sans compte ; ils paient au retrait, la vitrine n'affiche jamais de quantité. Vitrine coupée ou reprise en cours : vous en voyez un aperçu, le public lit « page non disponible ».",
    href: paths.bookshop.reservations(),
    hrefLabel: "Réservations",
    audience: MANAGE,
    screens: [paths.bookshop.reservations(), LIB],
    module: "bookshop",
  },
  {
    key: "KB-LIB-REVERSER",
    kind: "howto",
    title: "Reverser à un dépôt-vente et remettre la recette",
    questions: [
      "Combien doit-on au dépôt-vente ?",
      "reverser à l'éditeur",
      "déposer la recette de la librairie",
      "solde de la caisse de la librairie",
      "remettre l'argent de la librairie à l'église",
    ],
    answer:
      "Dans « Trésorerie » de la librairie : les soldes espèces et Wero, et la somme due à chaque origine (part figée à chaque vente, moins les reversements). « Reverser » paie une origine ; « Remise ou apport » enregistre un dépôt en banque, une remise à l'église ou un apport. Une remise « Remis sur » ou un reversement « Payé depuis » un compte de l'église apparaît tout seul dans la trésorerie de l'église.",
    href: paths.bookshop.tresorerie(),
    hrefLabel: "Trésorerie de la librairie",
    audience: TREASURY,
    screens: [paths.bookshop.tresorerie()],
    module: "bookshop",
  },
  {
    key: "KB-LIB-STATS",
    kind: "howto",
    title: "Statistiques de la librairie",
    questions: [
      "Chiffre d'affaires de la librairie",
      "meilleures ventes",
      "livres qui ne se vendent pas",
      "ventes du mois de la librairie",
      "rapport de la librairie",
      "croiser les ventes par âge et genre",
      "ventes par moment de culte",
      "prévision des ventes de la librairie",
    ],
    answer:
      "Dans « Statistiques », choisissez la période (« Ce mois », « 12 derniers mois », « Depuis le début »). La « Vue d'ensemble » montre chiffre d'affaires, part reversée, marge, stock valorisé, panier moyen, évolution avec prévision, publics (genre, âge, STAR), paiements, thèmes, éditeurs, moments de service, jours, coups de cœur, pouls des réceptions et stock faible : cliquer une valeur filtre tout le tableau de bord. « Data Studio » croise deux dimensions (ex. Moment × Âge) et s'exporte en CSV. « Tableaux » garde le détail, le stock dormant, l'« Export tableur » et le « Rapport A4 ».",
    href: paths.bookshop.statistiques(),
    hrefLabel: "Statistiques",
    audience: VIEW,
    screens: [paths.bookshop.statistiques()],
    module: "bookshop",
  },
  {
    key: "KB-LIB-COMMANDE",
    kind: "howto",
    title: "Commander des livres à une autre librairie",
    questions: [
      "Commander des livres à une autre église",
      "passer une commande à la librairie de Rennes",
      "sachet par fidèle",
      "annuler une commande de livres",
    ],
    answer:
      "Dans « Commandes », onglet « Commander », « Nouvelle commande » auprès d'une librairie qui vous partage son catalogue : un sachet par fidèle (nom complet, téléphone facultatif, livres), enregistrez puis « Envoyer à la librairie ». Elle ne reçoit que le prénom et l'initiale du nom. Vous êtes prévenu quand la commande est prête, puis remise ; vous pouvez l'annuler tant qu'elle n'est pas prête.",
    href: paths.bookshop.commandes(),
    hrefLabel: "Commandes",
    audience: ORDER,
    screens: [paths.bookshop.commandes()],
    module: "bookshop",
  },
  {
    key: "KB-LIB-FOURNIR",
    kind: "howto",
    title: "Préparer les commandes des autres églises",
    questions: [
      "Partager notre catalogue avec une autre église",
      "préparer une commande reçue",
      "commande d'une autre église",
      "marquer une commande prête",
    ],
    answer:
      "Dans « Commandes », onglet « Partages » : « Partager avec » ouvre votre catalogue à une église (révocable) et règle le seuil « stock faible ». Onglet « Reçues » : « Marquer reçue », « Commencer la préparation » en déclarant les indisponibilités, « Marquer prête » (l'église est prévenue), « Remettre à l'église » (une vente est enregistrée) puis « Marquer réglée ».",
    href: paths.bookshop.commandes(),
    hrefLabel: "Commandes",
    audience: MANAGE,
    screens: [paths.bookshop.commandes()],
    module: "bookshop",
  },
  {
    key: "KB-LIB-ORIGINES",
    kind: "howto",
    title: "Origines du stock et boutiques d'éditeurs",
    questions: [
      "Ajouter un dépôt-vente",
      "part due à l'éditeur",
      "fonds propre ou dépôt-vente",
      "ordre de vente des origines",
      "ajouter une boutique d'éditeur",
    ],
    answer:
      "Dans « Paramètres » : les origines du stock (fonds propre, dépôt-vente avec sa « Part due à l'origine (%) ») et leur priorité, qui décide quels exemplaires partent en premier à la vente ; et les boutiques d'éditeurs interrogées quand on cherche un ISBN au catalogue.",
    href: paths.bookshop.parametres(),
    hrefLabel: "Paramètres",
    audience: MANAGE,
    screens: [paths.bookshop.parametres()],
    module: "bookshop",
  },
];
