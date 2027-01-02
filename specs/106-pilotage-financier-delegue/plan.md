# Plan 106 — Pilotage financier délégué

Décision structurante : [ADR-0040](../../docs/adr/0040-pilotage-financier-delegue.md).

## Données

`finance_delegations` (église qui confie, église qui pilote, droits, empreinte du code, `liveKey`
unique = une seule délégation vivante) et `finance_delegation_members` (personnes nommées).
Migration additive `20270102090000_finance_delegations`.

## Modules

- `finance-delegation` (dépend de `core` seul) : cycle de vie, droits effectifs, notifications.
- Chaque module financier déclare ses droits délégables (`delegableCapabilities` du manifeste).
- `src/lib/finance-access.ts` : point neutre interrogé par `accounting`, `treasury` et `shuttle`, qui
  n'importent pas le module. Module absent ou base en échec : aucun droit délégué.

## Gardes

- `requireAccountingAccess` / `getAccountingPermissions`, `requireTreasuryAccess(église, niveau)`,
  `requireShuttleRead|Access|Manager` ; `requireChurchPermission` inchangée (ADR-0010).
- Église affichée : cookie `koinonia-finance-church`, sans aucun droit propre, relu par
  `getFinanceContext`. En-tête `x-finance-church` sur les écritures : écart ⇒ 412.
- Objet identifié : l'église de l'objet fait foi (`financeChurchFor`).

## Écrans

Bandeau de `finances/layout.tsx`, `/finances/regional`, carte « Pilotage financier » de
`/admin/eglise/[churchId]`, variantes en consultation de la trésorerie et de la navette.
