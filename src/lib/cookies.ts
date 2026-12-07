/** Lecture des cookies d'une requête, pure (aucune dépendance). */

/** Valeur d'un cookie de l'en-tête `Cookie`, par comparaison exacte du nom (sans expression régulière). */
export function cookieValue(header: string | null, name: string): string | null {
  for (const part of (header ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      const raw = part.slice(eq + 1).trim();
      try {
        return raw ? decodeURIComponent(raw) : null;
      } catch {
        return null;
      }
    }
  }
  return null;
}
