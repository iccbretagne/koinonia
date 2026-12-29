# ADR-0037 — Connexion rapide à la caisse par QR code, hors Google

- **Statut** : Accepté
- **Date** : 2026-12-06

## Contexte

À la librairie, plusieurs bénévoles se relaient sur le même ordinateur de caisse, et chaque vente
doit porter le compte de qui la fait (spec 097, lot 3). « Changer de vendeur » déconnectait
l'ordinateur et obligeait le bénévole suivant à se reconnecter avec Google : mot de passe, double
authentification, sur un poste partagé, pendant que la file attend. Or chaque bénévole a déjà son
téléphone, connecté à Koinonia.

L'authentification passe par Google OAuth (Auth.js v5), sessions en base (stratégie
« database », `PrismaAdapter`). Un fournisseur Credentials imposerait des sessions JWT à toute
l'application (déjà écarté pour la connexion de développement).

## Décision

Koinonia ouvre une **session en base** au nom d'un compte déjà authentifié sur un autre appareil,
par un échange en trois temps (« connexion croisée ») :

1. L'ordinateur de la caisse, **déjà connecté** avec un compte qui peut vendre dans l'église,
   demande un code (`POST /api/bookshop/quick-login`). Il reçoit un **jeton** (affiché en QR) et
   garde un **secret** dans un cookie `HttpOnly`, `SameSite=Strict`, limité aux routes de la
   connexion rapide. Seules les empreintes SHA-256 sont stockées (`bookshop_quick_logins`).
2. Le téléphone du vendeur lit le QR (adresse `/ressources/librairie/connexion/<jeton>`), montre
   à qui la caisse passera et **confirme**. L'église qui fait foi est celle du code ; le vendeur
   doit pouvoir y vendre (`bookshop:sell` ou équipe Librairie), sinon l'écran n'existe pas.
3. L'ordinateur, qui interroge l'état avec son secret, **consomme** le code, revérifie le droit
   du vendeur, supprime sa session en cours et en crée une de **12 h** au nom du vendeur
   (`replaceSession`, `src/lib/session-login.ts` : ligne `Session` + cookie d'Auth.js, comme
   `/api/auth/dev-login`). Journalisé (`logAudit`, `BookshopQuickLogin`).

Code valable **2 minutes**, à **usage unique** (prises conditionnelles), purgé après 24 h. La
fonction est **limitée à la caisse de la librairie** (décision du 2026-12-06) : pas de bouton sur
la page de connexion, pas d'usage pour un autre écran.

**Démarrage sans personne connecté : poste de caisse enregistré** (décision du 2026-12-06). En
début de journée, l'ordinateur n'a pas de session pour demander un code. Un responsable de la
librairie (`bookshop:manage`) l'**enregistre une fois** depuis Paramètres : l'ordinateur garde une
clé dans un cookie longue durée (`koinonia-till`, `HttpOnly`, 400 jours), seule son empreinte est en
base (`bookshop_tills`). Le **lien de démarrage** `/caisse` (public) redirige vers la caisse si
quelqu'un est connecté ; sinon, sur un poste enregistré et non retiré, il demande un code par les
routes publiques `/api/bookshop/public/till-login` (débit limité par adresse) ; ailleurs, il ne
propose que la connexion Google. Le code est rattaché au poste : à l'ouverture, il doit venir de
ce poste et de son église. Les responsables voient les postes et en retirent un à tout moment.

**Session de caisse limitée à la librairie** (amendement du 2026-12-27). La session ouverte par la
connexion rapide porte `Session.scope = "TILL"` (`src/lib/till-session.ts`) :

- `auth()` ne la rend que sous `/ressources/librairie`, `/api/bookshop`, `/librairie` et `/caisse`,
  quels que soient les autres rôles du vendeur. Ailleurs, une page ramène à la caisse et une API
  répond comme sans session. L'adresse vient du proxy (`x-koinonia-pathname`) ; absente, refus ;
- ses 12 heures sont tenues : Auth.js prolongeait à 30 jours toute session plus courte, la
  prolongation est ignorée pour cette portée (`keepTillExpiry`) ;
- elle ne confirme pas le code d'une autre caisse : il faut le téléphone du vendeur ;
- l'écran n'affiche que la librairie (`TillShell`), sans menu, recherche ni cloche.

« Changer de vendeur » est inchangé. Une connexion Google sur ce poste ouvre toujours une session
ordinaire. La migration ferme les sessions des comptes ayant déjà utilisé la connexion rapide.

## Alternatives considérées

- **Bouton « Se connecter avec mon téléphone » sur la page de connexion, pour tous** — plus
  utile, mais ouvre à tout compte (Admins compris) le risque d'hameçonnage par QR décrit
  ci-dessous, depuis n'importe quel poste. Écarté pour l'instant ; la mécanique le permettrait.
- **Fournisseur Credentials d'Auth.js** — impose des sessions JWT à toute l'application.
- **Code PIN par vendeur sur la caisse** — un secret de plus à gérer, réutilisable, et sans
  rapport avec le compte Google déjà protégé.
- **Changer seulement le « vendeur affiché » sans changer la session** — la vente porterait un
  nom choisi dans une liste, sans preuve que la personne est présente.

## Conséquences

- Le vendeur passe la caisse en quelques secondes, sans saisir de mot de passe sur un poste
  partagé ; la session dure une journée de service, pas les 30 jours habituels.
- **Risque résiduel — hameçonnage par QR** : quelqu'un qui affiche son propre code et le fait
  confirmer à un vendeur ouvrirait une session à son nom. Il faudrait qu'il ait lui-même accès à
  la caisse **de la même église** (pour obtenir un code), que le vendeur confirme dans les
  2 minutes malgré l'avertissement « Ne confirmez que si vous êtes devant la caisse », et la
  confirmation comme l'ouverture sont journalisées. Accepté à cette échelle (équipe connue, poste
  physique) ; à réexaminer avant toute extension à la page de connexion.
- Photographier le QR ne suffit pas : sans le secret gardé par l'ordinateur, le code ne s'ouvre
  sur aucun autre appareil.
- **Sans session, seul un poste enregistré** obtient un code : on ne peut pas fabriquer un QR
  depuis n'importe quel ordinateur pour le faire confirmer à distance. La clé du poste est un
  secret de l'ordinateur (vol du poste ⇒ le retirer dans Paramètres) ; elle n'ouvre aucune
  session à elle seule, il faut toujours la confirmation d'un vendeur sur son téléphone.
- La table n'a pas de clé étrangère : ses lignes vivent quelques minutes et rien n'y renvoie.
- `replaceSession` reste le seul endroit, avec la connexion de développement, qui crée une
  session hors d'Auth.js ; tout nouvel usage passe par un ADR.

## Références

- Spec 097, lot 8f (`specs/097-librairie/spec.md`)
- `src/modules/bookshop/services/quick-login.ts`, `src/app/api/bookshop/quick-login/`,
  `src/app/api/bookshop/tills/`, `src/app/api/bookshop/public/till-login/`, `src/app/caisse/`,
  `src/lib/session-login.ts`, `src/app/(auth)/ressources/librairie/connexion/[token]/`
