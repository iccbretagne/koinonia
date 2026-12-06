import { ageBandLabel } from "@/lib/age-bands";

/**
 * Schémas purs du module (sans Prisma ni NextAuth), importables par les contrats d'API
 * (ADR-0023) et les formulaires.
 */

/**
 * Tranches d'âge de la demande de rendez-vous pastoral : les quatre tranches communes à Koinonia
 * (`@/lib/age-bands`, décision du 2026-12-06), libellé complet. La tranche est recopiée telle
 * quelle dans le message de la demande : les demandes plus anciennes gardent leur texte
 * (« 21-30 ans »…).
 */
export const CARE_AGE_RANGES = [ageBandLabel("under18"), ageBandLabel("youngAdult"), ageBandLabel("adult"), ageBandLabel("senior")] as const;
