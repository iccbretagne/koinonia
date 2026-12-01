# ADR-0035 — Jeton délégué hors session, borné à une capacité et réévalué à chaque appel

- **Statut** : Accepté
- **Date** : 2026-11-30

## Contexte

Jusqu'ici, Koinonia ne connaît que trois façons d'être appelé :

1. **la session du navigateur** (Auth.js) ;
2. **les jetons OAuth du serveur MCP** (ADR-0029), qui ne valent que pour `/api/mcp/server` ;
3. **les liens par jeton** donnés à une personne **sans compte** (billet, réservation,
   questionnaire, entretien, formulaire). Ce jeton désigne un objet, et non les droits de quelqu'un.

La spec 095 demande autre chose. Un script lancé sur le PC d'une personne **connectée** doit
envoyer des photos **en son nom** : elles sont validées d'office avec elle comme validatrice. Le
script ne passe ni par le navigateur, ni par le serveur MCP, puisque les fichiers ne doivent
jamais transiter par la conversation. C'est donc un quatrième mode : un jeton **délégué** par un
compte, utilisé **hors session**, sur des routes **hors MCP**.

Le risque est connu. Un jeton qui transporte les droits d'une personne devient un mot de passe
de substitution. S'il vit longtemps, s'il ouvre plusieurs routes ou s'il fige les droits du
moment de sa création, sa fuite coûte autant que celle du compte.

## Décision

On autorise un jeton délégué hors session **seulement** sous les règles suivantes :

1. **Une capacité, pas une identité.** Le jeton ouvre **une seule action** sur **un seul objet**.
   Pour la spec 095 : envoyer des photos vers un événement médias. Il ne permet aucune lecture et
   aucune autre route. Les routes qui l'acceptent sont dédiées : elles n'acceptent ni session ni
   autre jeton, et la session n'y donne rien.
2. **Émis seulement par une action confirmée.** Le jeton est créé par une action
   « aperçu puis confirmation » du serveur MCP (ou, plus tard, par un écran). Il est rendu **une
   seule fois**. Seule son **empreinte SHA-256** est stockée, ce qui rend toute réémission
   impossible.
3. **Lié et borné.** Le jeton est lié à son auteur, à son église, à son objet et à la connexion
   d'assistant qui l'a émis. Il porte une **expiration courte** et un **plafond d'usage**, et il
   est **révocable** par son auteur et par l'administration de l'église.
4. **Droits réévalués à chaque appel.** Le jeton ne fige aucun droit. À chaque appel, on
   reconstruit la session de l'auteur (`buildSessionForUser`, comme le serveur MCP) et on
   réapplique **les mêmes règles que l'écran** dans l'église de l'objet. On vérifie aussi que la
   fonction émettrice est toujours active pour l'église et que la connexion émettrice n'est pas
   révoquée. Si une seule condition manque, l'appel est refusé.
5. **En-tête seulement.** Le jeton voyage dans `Authorization: Bearer`, jamais dans l'adresse. Il
   n'est écrit dans aucun journal et a un préfixe reconnaissable (`kmi_`). Ses routes sont
   déclarées publiques au manifeste, avec leur méthode, parce que le proxy ne voit pas de cookie.
   C'est le gestionnaire de la route qui valide le jeton.
6. **Débit limité** par jeton et par adresse IP.

Le module métier (ici `media`) garde la donnée : jeton, compteurs, éléments reçus. Le contrôle
des droits de l'auteur est composé dans `src/app`, car il touche au socle d'authentification et
au module `mcp`, que `media` n'importe pas.

## Export (spec 096)

Le chemin inverse (télécharger les photos validées d'un événement médias vers le PC) applique les
mêmes six règles, avec un jeton **distinct** :

- **Jeton `kme_` sur ses propres tables** (`media_export_tickets`, `media_export_items`) : un jeton
  d'un sens n'est jamais trouvé par l'autre (`kmi_` refusé à l'export, `kme_` à l'import).
- **Capacité** : lire et télécharger les photos validées d'**un** événement, par les seules routes
  `POST /api/media/export/{list,sign,done}` (publiques au manifeste, `Authorization: Bearer`).
- **Droits** : ceux de l'accès Galerie (`canMediaGallery`), réévalués à chaque appel dans l'église de
  l'événement, avec la fonction active et la connexion émettrice non révoquée. Une photo n'est servie
  que si elle est validée **à l'appel**.
- **Quota** (2 000) compté sur les **photos distinctes** servies : retélécharger une photo déjà
  servie (reprise) ne consomme rien. Durée 6 h, révocable par l'auteur et par `media:manage`.
- **Adresses GET signées de 5 minutes** vers le stockage : le script télécharge directement, et
  aucun fichier ni aucune adresse ne passe par la conversation.
- **Socle commun** `authorizeDelegatedTicket` (`src/app/api/media/_tickets/authorize.ts`), partagé
  avec l'import : seules changent la table du jeton et la permission évaluée.

## Alternatives considérées

- **Envoyer les photos par le serveur MCP** (outil d'envoi base64 ou par URL, comme les images
  du portail). *Écarté* : les fichiers passeraient par la conversation (volume, coût, fuite dans
  l'historique de l'assistant). La spec l'interdit.
- **Réutiliser le jeton OAuth MCP dans le script.** *Écarté* : il ouvre tout le serveur MCP,
  vit 90 jours en se renouvelant, et le copier dans un script élargit son exposition.
- **Faire porter au jeton un instantané des droits** (« valide car l'auteur avait le droit à
  l'émission »). *Écarté* : une personne retirée de l'équipe garderait son pouvoir d'envoi
  jusqu'à l'expiration.
- **Un lien par jeton classique** (comme `/collecte/<jeton>`). *Écarté* : un tel lien met le
  jeton dans l'adresse et désigne un objet sans engager les droits d'un compte, alors qu'ici les
  photos sont validées au nom de quelqu'un.
- **Une clé d'API personnelle de longue durée.** *Écarté* : ce serait une identité générale, sans
  objet ni plafond, contraire à la règle 1.

## Conséquences

- Tout futur jeton délégué (envoi de documents, synchronisation…) doit respecter ces six règles
  ou passer par un nouvel ADR. Les tests d'un tel jeton couvrent au minimum : autre objet, autre
  route, expiré, épuisé, révoqué, droits retirés, fonction coupée, connexion révoquée.
- Chaque appel coûte une reconstruction de session (quelques requêtes). C'est acceptable au
  rythme d'un envoi de photos, mais un usage à haut débit demanderait de revoir ce point.
- Le jeton apparaît une fois dans la conversation avec l'assistant, puisqu'il faut bien le
  remettre à la personne. Sa durée courte et sa révocation limitent cette exposition.

## Références

- Specs et plans : `specs/095-import-photos-assistant/`, `specs/096-export-photos-assistant/`
- ADR-0010 (accès transverse borné à une capacité), ADR-0012 (surface HTTP déclarée),
  ADR-0029 (serveur MCP), ADR-0021 (tâches cron)
