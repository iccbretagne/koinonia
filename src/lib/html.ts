/** Échappe un texte libre avant de l'écrire dans du HTML (emails). */
export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

/** Copie de `params` dont les textes sont échappés ; les autres valeurs ne changent pas. */
export function escapeFields<T extends object>(params: T): T {
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => [key, typeof value === "string" ? escapeHtml(value) : value])
  ) as T;
}
