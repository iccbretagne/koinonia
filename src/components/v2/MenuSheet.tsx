"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, ExternalLink } from "lucide-react";
import BottomSheet from "@/components/ui/BottomSheet";
import { Badge } from "@/components/ui/Badge";
import AccountActions, { type AccountActionsProps } from "@/components/AccountActions";
import { sheetGroup, sheetOverline } from "@/components/nav-styles";
import type { Responsibility, ResponsibilityItem } from "@/lib/ux-v2/responsibilities";
import SearchTrigger from "./SearchTrigger";

/** En dessous, tout est déplié : rien à ouvrir pour trouver. */
const OPEN_ALL_UNDER = 12;

const rowClass = `flex min-h-14 w-full items-center gap-3 px-3.5 py-2 text-left transition-colors duration-120 hover:bg-surface
  focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus`;

export function ResponsibilityLink({
  item,
  active = false,
  onNavigate,
  className = rowClass,
}: {
  readonly item: ResponsibilityItem;
  readonly active?: boolean;
  readonly onNavigate?: () => void;
  readonly className?: string;
}) {
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className={`block text-base font-semibold leading-[22px] ${active ? "text-brand-text" : "text-ink"}`}>{item.label}</span>
        {item.description && <span className="block text-[13px] leading-[18px] text-ink-muted">{item.description}</span>}
      </span>
      {item.badge !== undefined && <Badge count={item.badge} />}
      {item.external ? (
        <>
          <ExternalLink aria-hidden="true" className="size-4 shrink-0 text-ink-subtle" strokeWidth={1.75} />
          <span className="sr-only">(nouvel onglet)</span>
        </>
      ) : (
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-subtle" strokeWidth={1.75} />
      )}
    </>
  );
  if (item.external) {
    return (
      <a href={item.href} target="_blank" rel="noopener noreferrer" className={className} onClick={onNavigate}>
        {content}
      </a>
    );
  }
  return (
    <Link href={item.href} aria-current={active ? "page" : undefined} className={`${className} ${active ? "bg-brand-soft" : ""}`} onClick={onNavigate}>
      {content}
    </Link>
  );
}

/**
 * Menu de l'interface 2.0 : un seul niveau, rangé par responsabilité, chaque écran avec une phrase.
 * Peu d'écrans : tout est visible. Beaucoup (administration) : les blocs se déplient, celui de
 * l'écran courant est ouvert et chaque titre annonce ce qu'il contient.
 */
export default function MenuSheet({
  open,
  onClose,
  groups,
  activePage,
  ...account
}: AccountActionsProps & {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly groups: readonly Responsibility[];
  readonly activePage: string | null;
}) {
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const openAll = total <= OPEN_ALL_UNDER;
  const current = groups.find((g) => g.items.some((i) => i.href === activePage))?.key;
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  return (
    <BottomSheet open={open} onClose={onClose} title="Menu">
      <SearchTrigger onOpen={onClose} className="mb-5" />
      <div className="flex flex-col gap-5">
        {groups.map((g) => {
          const Icon = g.icon;
          const list = (
            <ul className="divide-y divide-line">
              {g.items.map((item) => (
                <li key={item.href}>
                  <ResponsibilityLink item={item} active={item.href === activePage} onNavigate={onClose} />
                </li>
              ))}
            </ul>
          );
          if (openAll) {
            return (
              <section key={g.key} aria-label={g.title}>
                <h3 className={sheetOverline}>{g.title}</h3>
                <div className={sheetGroup}>{list}</div>
              </section>
            );
          }
          const isOpen = toggled[g.key] ?? g.key === (current ?? "service");
          return (
            <section key={g.key} className={`${sheetGroup} -mb-2`}>
              <h3>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setToggled((t) => ({ ...t, [g.key]: !isOpen }))}
                  className={`${rowClass} cursor-pointer`}
                >
                  <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-control bg-surface text-brand-text">
                    <Icon className="size-5" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-[15px] font-semibold leading-[22px] text-ink">{g.title}</span>
                    {!isOpen && (
                      <span className="block truncate text-[13px] leading-[18px] text-ink-muted">{g.items.map((i) => i.label).join(", ")}</span>
                    )}
                  </span>
                  {g.badge !== undefined && <Badge count={g.badge} />}
                  <ChevronDown
                    aria-hidden="true"
                    className={`size-5 shrink-0 text-ink-subtle transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                    strokeWidth={1.75}
                  />
                </button>
              </h3>
              {isOpen && <div className="border-t border-line">{list}</div>}
            </section>
          );
        })}
        <section className="mt-1">
          <h3 className={sheetOverline}>Mon compte</h3>
          <AccountActions {...account} variant="sheet" onNavigate={onClose} />
        </section>
      </div>
    </BottomSheet>
  );
}
