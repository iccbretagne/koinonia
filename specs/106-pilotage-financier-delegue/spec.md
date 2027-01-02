# Spec 106 — Pilotage financier délégué entre églises

- **Numéro** : 106
- **Statut** : Validée (décisions d'Ismaël du 2027-01-02)
- **Créée le** : 2027-01-02

## Contexte & problème

La compta de l'église mère (ICC Rennes) doit tenir les comptes de ses églises filles (Saint-Brieuc,
Vannes), dont certaines n'ont pas de comptable. Le seul moyen existant est de donner à chaque
personne un rôle dans chaque église : trop large (le rôle ouvre d'autres écrans), dispersé, et rien
ne dit qui a confié quoi à qui. Une église doit aussi pouvoir rester entièrement indépendante.

## Comportement attendu

1. L'Admin d'une église ouvre « Pilotage financier » dans ses paramètres, choisit ce qu'il confie
   (Consultation, Pilotage partiel, Pilotage complet, ou à la carte) et obtient un code.
2. Le code est montré **une seule fois**, sert une seule fois et expire après 24 heures.
3. L'Admin de l'église qui pilote saisit le code, voit ce qui lui est confié, choisit les personnes
   (nommées, ou **toute l'équipe compta**) et accepte.
4. Le **Super Admin** peut mettre le pilotage en place directement, sans code.
5. Dans les deux cas, **tous les Admins des deux églises** et les personnes désignées sont prévenus.
6. Dans l'espace Finances, la personne désignée choisit les comptes affichés. Un bandeau les nomme
   toujours. La **vue régionale** montre chaque église tenue et ce qui y attend.
7. Chacune des deux églises peut y mettre fin ; l'accès cesse aussitôt, les écritures restent.

## Règles métier

- **RG1.** Un droit s'exerce si la délégation est active, le contient, que la personne est désignée,
  **et** qu'elle tient ce même droit par un rôle dans l'église qui pilote.
- **RG2.** L'église qui confie choisit les droits ; celle qui pilote choisit les personnes.
- **RG3.** Une église a au plus une délégation en cours. Une délégation ne se prolonge jamais vers
  une troisième église.
- **RG4.** Ne se confient jamais : rouvrir un mois clôturé, la page de dons et l'IBAN, la trésorerie
  de la librairie, les emails de la compta, les rôles, la délégation elle-même, déposer une demande.
- **RG5.** Le pilotage complet est permis sans comptable local.
- **RG6.** Aucun chiffre n'est additionné entre églises.
- **RG7.** Code inconnu, expiré, annulé ou déjà utilisé : même réponse.
- **RG8.** Chaque changement est journalisé dans les deux églises ; chaque écriture faite par
  délégation porte la délégation et l'église d'origine.
- **RG9.** Un écran resté ouvert sur une autre église ne peut pas écrire dans celle choisie depuis.

## Critères d'acceptation

- [x] Confier par code, accepter, tenir les comptes, réduire à la consultation, reprendre.
- [x] Mise en place directe par le Super Admin, pour toute l'équipe compta.
- [x] Hors de Finances, la personne n'a aucun accès à l'église pilotée.
- [x] Module désactivé : chaque église fonctionne comme avant.

## Hors périmètre

- Double validation d'un paiement (plus tard, décision d'Ismaël).
- Dons et trésorerie de la librairie ; accès par l'assistant intégré et les assistants IA.
