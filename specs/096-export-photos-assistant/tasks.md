# Tâches — Export de photos piloté par un assistant IA (096)

- **Spec** : `./spec.md` · **Plan** : `./plan.md`
- **Statut** : En cours

## Tâches

### 1. Données
- [ ] **T1** — Enum `MediaExportItemStatus`, modèles `MediaExportTicket` / `MediaExportItem`, migration additive `096_media_export`

### 2. Socle
- [ ] **T2** — `canMediaGallery(session, churchId)` ; `requireMediaGalleryAccess` réécrite dessus *(`src/lib/auth.ts`)*
- [ ] **T3** — Socle commun `authorizeDelegatedTicket` ; `_ticket.ts` de l'import branché dessus, comportement inchangé
- [ ] **T4** — Storage : `getObjectSize`, adresse GET signée 5 min
- [ ] **T5** — Service `export-tickets.ts` (création `kme_`, état, quota distinct, signature, suivi, révocation, statut, exportables, maintenance) ; cron existante appelle aussi la maintenance export

### 3. API
- [ ] **T6** — `POST /api/media/export/{list,sign,done}` + contrats, déclarées `public` POST
- [ ] **T7** — `GET /api/media-events/[id]/export-tickets`, `DELETE …/[ticketId]` + contrats

### 4. Assistant
- [ ] **T8** — Prédicat `mediaPhotosExporter`, « exportables » dans `media.events`, actions `media_export_ticket_*`, `media_export_status`, `revoke_media_export_ticket_*`, libellés

### 5. Script & UI
- [ ] **T9** [P] — `public/outils/koinonia-export-photos.ps1` + test statique + essai Windows PowerShell 5.1
- [ ] **T10** [P] — Section « Exports par l'assistant » sur la page de l'événement

### 6. Tests & docs
- [ ] **T11** — Tests du plan
- [ ] **T12** — ADR-0035 (paragraphe Export), CLAUDE.md, `docs/auth.md`, exploitation, fiche assistant, guide, CHANGELOG, `npm run openapi`

## Vérification finale
- [ ] `npm run typecheck`, `npm run lint`, `npm run lint:boundaries`, `npm run test` (build : CI)
- [ ] PR vers `main`, CI verte, déploiement en recette
