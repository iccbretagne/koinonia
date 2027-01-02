# ADR-0040 — Pilotage financier délégué entre églises

- **Statut** : Accepté
- **Date** : 2027-01-02

## Contexte

Une église mère doit tenir les comptes de ses églises filles (spec 107). C'est le quatrième accès
transverse du projet, et le premier qui **écrit** sur des données sensibles. Trois voies :

1. donner des rôles dans chaque église : trop large, et sans trace de qui a confié quoi ;
2. élargir `requireChurchPermission` : écarté par l'[ADR-0010](0010-acces-transverse-inter-eglises.md) ;
3. un objet de délégation dédié, lu par les seules gardes financières.

## Décision

1. **Objet à deux côtés** (comme l'[ADR-0036](0036-commandes-entre-eglises.md)) : l'église qui confie
   choisit les droits, celle qui pilote choisit les personnes, chacune peut y mettre fin. Le Super
   Admin peut agir directement. Aucun rôle n'est créé dans l'église pilotée.
2. **Droit effectif = intersection**, relue en base à chaque requête : délégation active ∧ droit
   confié et encore déclaré ∧ personne désignée ∧ même permission tenue **par un rôle** dans
   l'église qui pilote. La règle lit des rôles, jamais d'autres délégations : elle n'est pas
   transitive, et retirer un rôle ou révoquer agit dès la requête suivante.
3. **Liste fermée de droits délégables**, déclarée par chaque module (`delegableCapabilities`). Ce
   qui n'y figure pas ne se délègue pas ; une clé inconnue est ignorée.
4. **Inversion de dépendance** : `accounting`, `treasury` et `shuttle` interrogent
   `@/lib/finance-access`, jamais `finance-delegation`. Module désactivé ou lecture en échec :
   aucun droit délégué (échec fermé).
5. **Église affichée ≠ droit.** L'église pilotée se choisit dans l'espace Finances, pas dans le
   sélecteur général. Le cookie ne confère rien. Une écriture annonce l'église de son écran ; un
   écart répond 412. Pour un objet identifié, l'église de l'objet fait foi.
6. **Code à usage unique** : 12 caractères tirés au hasard, 24 h, empreinte SHA-256 seule en base,
   prise conditionnelle, réponse uniforme, débit limité.
7. **Traçabilité** : `logAudit` ajoute lui-même `via: "delegation"`, la délégation et l'église
   d'origine à tout geste fait par une personne sans rôle dans l'église. Si elle y a aussi un
   autre rôle (STAR, Ministre…), ses écritures financières portent la même mention, avec
   `localRole: true`.

## Conséquences

- Toute route ou page qui vérifie `accounting:view`, `accounting:stats` ou `accounting:manage` passe
  par `requireAccountingAccess` ou `getAccountingPermissions` : `accounting-guard.test.ts` le tient.
- La garde de la trésorerie exige l'**écriture** par défaut : une route qui oublie son niveau refuse
  un lecteur, jamais l'inverse.
- `finance-access.test.ts` vérifie la non-contamination : hors de ces gardes, l'église pilotée
  n'existe pas. L'assistant et le serveur MCP n'y ont pas accès.
- Chaque requête financière d'une personne sans rôle local lit une table de plus.

## Alternatives écartées

- Église pilotée dans le sélecteur général : ferait croire à un accès à toute l'église.
- Droits gardés en session : la révocation n'aurait pas d'effet immédiat.
- Total régional : mélangerait des comptabilités distinctes.
