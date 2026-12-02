"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";

/**
 * Appel d'une route `/api/bookshop/…` depuis un écran de la librairie : message de succès,
 * message d'erreur de l'API, puis rafraîchissement des données serveur.
 */
export function useBookshopApi() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const call = useCallback(
    async <T = unknown>(url: string, init: RequestInit & { json?: unknown }, success?: string): Promise<T | null> => {
      setBusy(true);
      try {
        const { json, ...rest } = init;
        const res = await fetch(url, {
          ...rest,
          ...(json === undefined ? {} : { body: JSON.stringify(json), headers: { "Content-Type": "application/json" } }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error((body as { error?: string }).error ?? "Action impossible. Réessayez dans un instant.");
          return null;
        }
        if (success) toast.success(success);
        router.refresh();
        return body as T;
      } catch {
        toast.error("Connexion impossible. Réessayez dans un instant.");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [router, toast]
  );

  return { call, busy };
}

export const euro = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
