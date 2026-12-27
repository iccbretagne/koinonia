import { isPossiblePhoneNumber } from "libphonenumber-js";
import { z } from "zod";

/**
 * Validation des numéros de téléphone saisis dans Koinonia, à l'écran comme sur le serveur.
 *
 * - Un numéro sans indicatif est lu comme français (« 06 12 34 56 78 ») ; un numéro étranger
 *   s'écrit avec son indicatif (« +225 07 12 34 56 78 » ou « 00225 07 12 34 56 78 »).
 * - On vérifie la **longueur possible** pour le pays (`isPossiblePhoneNumber`), pas les plages
 *   attribuées : une nouvelle plage ouverte par un opérateur reste acceptée sans attendre une
 *   mise à jour des données de `libphonenumber-js` (tenues à jour par Dependabot).
 * - Le numéro est gardé **tel que saisi** (seulement débarrassé des espaces autour) : aucune
 *   normalisation, pour ne pas changer la recherche ni la détection des doublons existantes.
 */

export const PHONE_INVALID_MESSAGE = "Numéro de téléphone invalide";
export const PHONE_REQUIRED_MESSAGE = "Le téléphone est requis";

/** Chiffres, espaces, +, (, ), ., -, / : jamais de lettres (extensions, numéros « mots »). */
const PHONE_CHARACTERS = /^[+\d\s().\-/]+$/;

export function isValidPhone(value: string): boolean {
  const phone = value.trim();
  if (!phone || !PHONE_CHARACTERS.test(phone)) return false;
  try {
    return isPossiblePhoneNumber(phone, "FR");
  } catch {
    return false;
  }
}

/** Téléphone obligatoire : refusé vide, fait d'espaces ou incohérent. */
export function requiredPhoneSchema(max = 40) {
  return z
    .string({ error: PHONE_REQUIRED_MESSAGE })
    .trim()
    .min(1, PHONE_REQUIRED_MESSAGE)
    .max(max, "Téléphone trop long")
    .refine(isValidPhone, PHONE_INVALID_MESSAGE);
}

/**
 * Téléphone facultatif : absent ⇒ `undefined` (champ non modifié), nul ou vide ⇒ `null` (effacé) ;
 * sinon un numéro cohérent.
 */
export function optionalPhoneSchema(max = 40) {
  return z
    .string()
    .trim()
    .max(max, "Téléphone trop long")
    .nullable()
    .transform((v) => v || null)
    .refine((v) => v === null || isValidPhone(v), PHONE_INVALID_MESSAGE)
    .optional();
}
