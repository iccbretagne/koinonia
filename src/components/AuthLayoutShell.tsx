"use client";

import { useState, useEffect, useMemo, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import BottomNav from "@/components/BottomNav";
import MoreSheet from "@/components/MoreSheet";
import TopBar, { type TopBarUser } from "@/components/TopBar";
import AssistantLauncher, { type AssistantShellProps } from "@/components/assistant/AssistantLauncher";
import GuidedTour from "@/components/GuidedTour";
import { PastoralViewHint, PastoralViewStrip } from "@/components/PastoralViewBadge";
import type { ServerAction } from "@/components/AccountActions";
import { useSidebarPref, useViewport } from "@/components/shell-state";
import {
  STAGING_BUILD_VERSION,
  STAGING_BANNER_HEADER_OFFSET_CLASS,
  STAGING_BANNER_SIDEBAR_CLASS,
  STICKY_TOP_OFFSET,
} from "@/lib/env-banner";
import {
  bottomDestinations,
  buildSpaces,
  paletteActions,
  resolveActive,
  searchablePages,
  type NavigationInput,
} from "@/lib/navigation";

// Type importe plutot que recopie : les copies locales avaient derive et
// omettaient PASTORAL_CARE_REFERENT, privant ce role des etapes de tour ciblees.
import type { RoleKey } from "@/lib/tour-steps";
import type { ChurchLogoSources } from "@/modules/core/schemas";
import { paths } from "@/lib/paths";
import MenuSheet from "@/components/v2/MenuSheet";
import { UxProvider } from "@/components/v2/UxContext";
import { bottomDestinationsV2 } from "@/lib/ux-v2/bottom";
import { buildIntents } from "@/lib/ux-v2/intents";
import { buildResponsibilities } from "@/lib/ux-v2/responsibilities";

/** Vue pastorale sur téléphone : le bandeau (2,5rem) s'ajoute sous la barre du haut. */
const PASTORAL_STICKY_TOP_CLASS =
  "[--k-sticky-top:var(--k-sticky-base)] max-md:[--k-sticky-top:calc(var(--k-sticky-base)+2.5rem)]";

interface AuthLayoutShellProps extends Omit<NavigationInput, "jobsUnseenCount" | "isPastoral"> {
  /** Vue pastorale active. */
  readonly isPastoral?: boolean;
  readonly userRole: RoleKey;
  readonly user: TopBarUser;
  readonly churches: { id: string; name: string }[];
  readonly currentChurchId: string | null;
  readonly churchName: string;
  /** `Church.primaryColor` : filet sous la barre supérieure et pastille du sélecteur d'église. */
  readonly headerColor?: string;
  /** Logo de l'église courante (spec 072), `null` : plumes ICC. */
  readonly churchLogo?: ChurchLogoSources | null;
  readonly hasBothRoles?: boolean;
  readonly switchViewAction?: ServerAction;
  readonly signOutAction: ServerAction;
  /** Instance de démo : lignes « Voir en tant que… » / « Revenir à mon compte » du menu du compte. */
  readonly demoSwitch?: { readonly impersonating: boolean };
  readonly children: React.ReactNode;
  readonly footer: React.ReactNode;
  /** Bandeau des messages système (spec 071), sous la barre supérieure. */
  readonly banner?: React.ReactNode;
  /** Instance où l'interface 2.0 est ouverte (spec 108) ; absent ailleurs, rien ne change. */
  readonly ui?: { readonly v2: boolean; readonly roles: readonly RoleKey[]; readonly switchAction: ServerAction };
  /** Assistant de prise en main (spec 075) ; absent ou inactif : aucune bulle, le guide reste au menu du compte. */
  readonly assistant?: AssistantShellProps;
}

/** Largeur réservée à la sidebar, lue par le `Toast` (`--k-sidebar-width`) pour se placer à côté. */
const SIDEBAR_WIDTH = { mobile: "0px", rail: "72px", expanded: "256px" } as const;

/**
 * Chargée à la demande (⌘K/Ctrl K ou loupe, jamais au chargement initial de la page) : son
 * module n'est récupéré qu'à la première ouverture, pas sur chaque page authentifiée.
 */
const CommandPalette = dynamic(() => import("@/components/CommandPalette"), { ssr: false });

/**
 * Coquille de l'espace authentifié (spec 055, lot 3) : sidebar (≥ 768px), barre supérieure,
 * barre du bas et panneau « Plus » (< 768px), palette de recherche. Toutes les entrées de
 * navigation viennent d'une seule définition (`@/lib/navigation`), construite à partir des
 * sections calculées par `(auth)/layout.tsx`.
 */
export default function AuthLayoutShell({
  isPastoral = false,
  userRole,
  user,
  churches,
  currentChurchId,
  churchName,
  headerColor = "#5E17EB", // Church.primaryColor par défaut : donnée, style inline (exception de migration.md)
  churchLogo = null,
  hasBothRoles = false,
  switchViewAction,
  signOutAction,
  demoSwitch,
  children,
  footer,
  banner,
  ui,
  assistant = { enabled: false, persona: "NIA", firstName: null },
  ...navInput
}: AuthLayoutShellProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // Une fois vrai (première ouverture), reste vrai : le module de la palette a été demandé,
  // inutile de le redemander à chaque fermeture/réouverture.
  const [paletteLoaded, setPaletteLoaded] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    // Changement de page : les panneaux se referment.
    setLastPath(pathname);
    setMoreOpen(false);
    setSearchOpen(false);
  }

  // ── Pastille "nouvelles offres" (spec 042) ──────────────────────────────
  // Centralisé ici : sidebar, barre du bas et panneau « Plus » la reçoivent par la navigation,
  // un seul sondage réseau évite les doublons et les remises à zéro incohérentes.
  const { hasJobs = false } = navInput;
  const [jobsUnseenCount, setJobsUnseenCount] = useState(0);

  useEffect(() => {
    if (!hasJobs) return;
    let cancelled = false;
    const fetchCount = async () => {
      try {
        const res = await fetch("/api/jobs/unseen-count");
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled) setJobsUnseenCount(data.count ?? 0);
      } catch {
        // Silencieux : la pastille reste simplement à sa dernière valeur connue.
      }
    };
    void fetchCount();
    const interval = setInterval(fetchCount, 60000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [hasJobs]);

  useEffect(() => {
    if (!hasJobs || pathname !== paths.jobs() || jobsUnseenCount === 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronisation avec une source externe (route courante)
    setJobsUnseenCount(0);
    fetch("/api/jobs/unseen-count", { method: "POST" }).catch(() => {
      // Silencieux : au pire le compteur se recale au prochain sondage.
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, hasJobs]);

  // ── Navigation (une seule définition) ───────────────────────────────────
  // navInput est recréé à chaque rendu mais ses valeurs viennent du layout serveur.
  const navInputKey = JSON.stringify(navInput);
  const spaces = useMemo(
    () => buildSpaces({ ...navInput, isPastoral, jobsUnseenCount }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navInputKey, isPastoral, jobsUnseenCount]
  );
  const active = resolveActive(spaces, pathname, searchParams.get("dept"));
  const v2 = ui?.v2 === true;
  const rolesKey = ui?.roles.join(",") ?? "";
  const destinations = useMemo(
    () =>
      v2 && !isPastoral
        ? bottomDestinationsV2(spaces, rolesKey.split(",") as RoleKey[])
        : bottomDestinations(spaces, { role: userRole, isPastoral }),
    [v2, rolesKey, spaces, userRole, isPastoral]
  );
  const responsibilities = useMemo(
    () => (v2 ? buildResponsibilities(spaces, { hasAbsences: !isPastoral && navInput.hasAbsences === true }) : []),
    [v2, spaces, isPastoral, navInput.hasAbsences]
  );
  const pages = useMemo(() => searchablePages(spaces), [spaces]);
  const actions = useMemo(
    () => paletteActions(navInput),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navInputKey]
  );
  const intents = useMemo(() => (v2 ? buildIntents(spaces, actions) : undefined), [v2, spaces, actions]);
  const ux = useMemo(
    () => ({
      v2,
      openSearch: () => {
        setPaletteLoaded(true);
        setSearchOpen(true);
      },
    }),
    [v2, setPaletteLoaded, setSearchOpen]
  );
  const moreBadge = spaces
    .filter((s) => !destinations.some((d) => d.space === s.key))
    .reduce((sum, s) => sum + (s.badge ?? 0), 0);

  // ── Raccourci ⌘K / Ctrl K ───────────────────────────────────────────────
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMoreOpen(false);
        setPaletteLoaded(true);
        setSearchOpen((o) => !o);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ── Largeur de la sidebar pour le Toast (monté hors de la coquille) ─────
  const [pref] = useSidebarPref();
  const viewport = useViewport();
  useEffect(() => {
    if (!viewport) return;
    let width: string = SIDEBAR_WIDTH.expanded;
    if (viewport === "mobile") width = SIDEBAR_WIDTH.mobile;
    else if (viewport === "tablet" || pref === "rail") width = SIDEBAR_WIDTH.rail;
    const root = document.documentElement;
    root.style.setProperty("--k-sidebar-width", width);
    return () => {
      root.style.removeProperty("--k-sidebar-width");
    };
  }, [viewport, pref]);

  const accountActions = { hasBothRoles, isInPastoralMode: isPastoral, switchViewAction, signOutAction, demoSwitch, uiSwitch: ui ? { v2, action: ui.switchAction } : undefined };

  return (
    <UxProvider value={ux}>
    <div
      className={`min-h-dvh bg-bg md:flex ${isPastoral ? PASTORAL_STICKY_TOP_CLASS : "[--k-sticky-top:var(--k-sticky-base)]"}`}
      style={{ "--k-sticky-base": STICKY_TOP_OFFSET } as CSSProperties}
    >
      <Sidebar
        spaces={spaces}
        active={active}
        churches={churches}
        currentChurchId={currentChurchId}
        churchName={churchName}
        churchColor={headerColor}
        churchLogo={churchLogo}
        stickyClassName={STAGING_BUILD_VERSION ? STAGING_BANNER_SIDEBAR_CLASS : "top-0 h-dvh"}
      />

      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        {/* Barre supérieure — décalée sous le bandeau de recette (fixe, hors flux) plutôt que de
            passer dessous au défilement. */}
        <TopBar
          spaces={spaces}
          user={user}
          churches={churches}
          currentChurchId={currentChurchId}
          churchName={churchName}
          churchColor={headerColor}
          churchLogo={churchLogo}
          onOpenSearch={ux.openSearch}
          stickyClassName={STAGING_BUILD_VERSION ? STAGING_BANNER_HEADER_OFFSET_CLASS : "top-0"}
          {...accountActions}
        />

        {/* Vue pastorale (issue #882) : bandeau sur téléphone, la pastille de la barre du haut sur ordinateur. */}
        {isPastoral && <PastoralViewStrip hasBothRoles={hasBothRoles} switchViewAction={switchViewAction} />}
        {banner}
        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-6 pt-4 md:px-6 md:pt-6">
          {/* Vue pastorale (issue #882) : rappel unique sur l'Accueil, pour qui a aussi la vue classique. */}
          {isPastoral && hasBothRoles && switchViewAction && pathname === paths.accueil() && (
            <PastoralViewHint switchViewAction={switchViewAction} />
          )}
          {children}
        </main>

        <div className="pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-0">{footer}</div>
      </div>

      <BottomNav
        destinations={destinations}
        active={active}
        moreBadge={moreBadge > 0 ? moreBadge : undefined}
        moreOpen={moreOpen}
        onMoreOpen={() => setMoreOpen(true)}
        moreText={v2 ? "Menu" : undefined}
      />

      {/* Bulle de l'assistant (spec 075), en bas à droite, au-dessus de la barre du bas */}
      <AssistantLauncher {...assistant} />

      {v2 ? (
        <MenuSheet
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          groups={responsibilities}
          activePage={active.page}
          {...accountActions}
        />
      ) : (
        <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} spaces={spaces} active={active} {...accountActions} />
      )}

      {paletteLoaded && (
        <CommandPalette
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          pages={pages}
          actions={actions}
          intents={intents}
          destinations={destinations}
          churchId={currentChurchId}
          canSearchMembers={!!navInput.hasMembersAccess}
          canSearchEvents={!!navInput.hasEventsAccess}
        />
      )}

      {/* Interactive guided tour */}
      <GuidedTour userRole={userRole} />
    </div>
    </UxProvider>
  );
}
