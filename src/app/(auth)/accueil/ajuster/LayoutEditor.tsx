"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button, IconButton, Select, Switch, useToast } from "@/components/ui";
import { paths } from "@/lib/paths";
import type { ResponsibilityKey } from "@/lib/ux-v2/responsibilities";

interface BlockInfo {
  readonly key: ResponsibilityKey;
  readonly title: string;
  readonly content: string;
}

/** Monter, descendre, masquer : des boutons plutôt qu'un glisser-déposer, plus sûrs au pouce. */
export default function LayoutEditor({
  role,
  initialOrder,
  initialHidden,
  blocks,
  models,
}: {
  readonly role: string | null;
  readonly initialOrder: readonly ResponsibilityKey[];
  readonly initialHidden: readonly ResponsibilityKey[];
  readonly blocks: readonly BlockInfo[];
  /** Rôles dont on peut régler le modèle ; vide sans `church:settings`. */
  readonly models: readonly { value: string; label: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const known = new Set(blocks.map((b) => b.key));
  const [order, setOrder] = useState<ResponsibilityKey[]>(() => initialOrder.filter((k) => known.has(k)));
  const [hidden, setHidden] = useState<ReadonlySet<ResponsibilityKey>>(() => new Set(initialHidden));
  const [saving, setSaving] = useState(false);

  function move(index: number, delta: number) {
    setOrder((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(index + delta, 0, item);
      return next;
    });
  }

  function toggle(key: ResponsibilityKey, shown: boolean) {
    setHidden((prev) => {
      const next = new Set(prev);
      if (shown) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function send(method: "PUT" | "DELETE") {
    setSaving(true);
    try {
      const res = await fetch("/api/home-layout", {
        method,
        ...(method === "PUT"
          ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(role ? { role } : {}), order, hidden: [...hidden] }) }
          : {}),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Enregistrement impossible");
      toast.success(role ? "Modèle enregistré" : "Accueil ajusté");
      if (!role) router.push(paths.accueil());
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Enregistrement impossible");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {models.length > 0 && (
        <Select
          label="Accueil à régler"
          value={role ?? ""}
          onChange={(e) => router.push(e.target.value ? paths.accueil.ajuster({ role: e.target.value }) : paths.accueil.ajuster())}
          options={[{ value: "", label: "Le mien" }, ...models.map((m) => ({ value: m.value, label: `Modèle : ${m.label}` }))]}
        />
      )}
      <ul className="overflow-hidden rounded-card border border-line bg-surface">
        {order.map((key, i) => {
          const block = blocks.find((b) => b.key === key)!;
          const isShown = !hidden.has(key);
          return (
            <li key={key} className="flex flex-col gap-1 border-t border-line px-4 py-3 first:border-t-0">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className={`text-base font-semibold leading-[22px] ${isShown ? "text-ink" : "text-ink-subtle"}`}>{block.title}</p>
                  <p className="truncate text-[13px] leading-[18px] text-ink-muted">{block.content}</p>
                </div>
                <IconButton icon={ArrowUp} aria-label={`Monter ${block.title}`} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton icon={ArrowDown} aria-label={`Descendre ${block.title}`} disabled={i === order.length - 1} onClick={() => move(i, 1)} />
              </div>
              <Switch label="Afficher sur l'accueil" checked={isShown} onChange={(v: boolean) => toggle(key, v)} />
            </li>
          );
        })}
      </ul>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button onClick={() => send("PUT")} disabled={saving}>
          {saving ? "Enregistrement…" : "Enregistrer"}
        </Button>
        {!role && (
          <Button variant="ghost" onClick={() => send("DELETE")} disabled={saving}>
            Revenir au réglage de mon rôle
          </Button>
        )}
      </div>
    </div>
  );
}
