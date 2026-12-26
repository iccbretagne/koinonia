import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/accueil" }));

const { default: PastoralViewBadge, PastoralViewPanel, PastoralViewStrip } = await import("../PastoralViewBadge");
const { dismissPastoralViewHint, isPastoralViewHintDismissed, PASTORAL_VIEW_HINT_KEY } = await import("@/lib/pastoral-view-hint");

const switchViewAction = async () => {};

describe("pastille « Vue pastorale » (issue #882)", () => {
  it("affiche le mot « Vue pastorale », fermée par défaut", () => {
    const html = renderToStaticMarkup(createElement(PastoralViewBadge, { hasBothRoles: true, switchViewAction }));
    expect(html).toContain("Vue pastorale");
    expect(html).toContain('aria-expanded="false"');
  });

  it("explication : écrans masqués et bascule pour qui a les deux vues", () => {
    const html = renderToStaticMarkup(createElement(PastoralViewPanel, { hasBothRoles: true, switchViewAction }));
    expect(html).toContain("Vous êtes en vue pastorale");
    expect(html).toContain("trésorerie");
    expect(html).toContain("Passer en vue classique");
  });

  it("profil pastoral seul : explication sans bascule", () => {
    const html = renderToStaticMarkup(createElement(PastoralViewPanel, { hasBothRoles: false, switchViewAction }));
    expect(html).toContain("Vous êtes en vue pastorale");
    expect(html).not.toContain("Passer en vue classique");
    expect(html).toContain("votre seule vue");
  });
});

describe("bandeau « Vue pastorale » sur téléphone", () => {
  it("texte lisible et bouton « Vue classique » pour qui a les deux vues", () => {
    const html = renderToStaticMarkup(createElement(PastoralViewStrip, { hasBothRoles: true, switchViewAction }));
    expect(html).toContain("Vue pastorale");
    expect(html).toContain("En savoir plus");
    expect(html).toContain("Vue classique");
    expect(html).toContain("md:hidden");
  });

  it("profil pastoral seul : pas de bouton de bascule", () => {
    const html = renderToStaticMarkup(createElement(PastoralViewStrip, { hasBothRoles: false, switchViewAction }));
    expect(html).toContain("En savoir plus");
    expect(html).not.toContain("Vue classique");
  });
});

describe("message unique de l'Accueil", () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };

  it("visible tant qu'il n'a pas été fermé, puis masqué pour de bon", () => {
    const store = memory();
    expect(isPastoralViewHintDismissed(store)).toBe(false);
    dismissPastoralViewHint(store);
    expect(store.getItem(PASTORAL_VIEW_HINT_KEY)).toBe("1");
    expect(isPastoralViewHintDismissed(store)).toBe(true);
  });

  it("stockage indisponible : aucune erreur, le message reste visible", () => {
    const broken = {
      getItem: () => {
        throw new Error("refusé");
      },
      setItem: () => {
        throw new Error("refusé");
      },
    };
    expect(() => dismissPastoralViewHint(broken)).not.toThrow();
    expect(isPastoralViewHintDismissed(broken)).toBe(false);
    expect(isPastoralViewHintDismissed(null)).toBe(false);
  });
});
