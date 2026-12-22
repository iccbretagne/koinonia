import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Chiffrement applicatif des notes d'entretien pastorales (spec 105, ADR-0039).
 *
 * AES-256-GCM, clé `PASTORAL_NOTES_KEY` (32 octets en base64) lue à l'exécution, **sans repli**
 * sur un autre secret : sans clé, le carnet est indisponible et rien n'est écrit en clair.
 * `PASTORAL_NOTES_PREVIOUS_KEYS` (liste séparée par des virgules) sert seulement à lire après
 * une rotation.
 *
 * Chaque chiffré est lié par AAD à son contexte (église, table, id, auteur, champ) : recopié sur
 * une autre ligne ou réattribué en base à un autre auteur, il ne se déchiffre plus.
 *
 * Format : `v1.<kid>.<iv>.<tag>.<chiffré>` (base64url), `kid` = 8 premiers caractères hexa du
 * SHA-256 de la clé.
 */

const VERSION = "v1";
const IV_BYTES = 12;

export interface SealContext {
  churchId: string;
  table: "contact" | "note";
  id: string;
  authorId: string;
  field: "name" | "body" | "prayer";
}

interface Key {
  kid: string;
  key: Buffer;
}

export class NotebookCryptoUnavailableError extends Error {
  constructor() {
    super("Chiffrement du carnet indisponible : PASTORAL_NOTES_KEY absente ou invalide");
    this.name = "NotebookCryptoUnavailableError";
  }
}

function parseKey(raw: string): Key | null {
  const key = Buffer.from(raw.trim(), "base64");
  if (key.length !== 32) return null;
  return { kid: createHash("sha256").update(key).digest("hex").slice(0, 8), key };
}

function currentKey(): Key | null {
  const raw = process.env.PASTORAL_NOTES_KEY;
  return raw ? parseKey(raw) : null;
}

function allKeys(): Key[] {
  const current = currentKey();
  const previous = (process.env.PASTORAL_NOTES_PREVIOUS_KEYS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map(parseKey)
    .filter((k): k is Key => k !== null);
  return current ? [current, ...previous] : previous;
}

/** Le carnet n'est ouvert que si une clé valide est configurée. */
export function isNotebookCryptoAvailable(): boolean {
  return currentKey() !== null;
}

function aad(ctx: SealContext): Buffer {
  return Buffer.from(
    ["koinonia:pastoral-notebook", VERSION, ctx.churchId, ctx.table, ctx.id, ctx.authorId, ctx.field].join("|"),
    "utf8"
  );
}

export function seal(plaintext: string, ctx: SealContext): string {
  const k = currentKey();
  if (!k) throw new NotebookCryptoUnavailableError();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", k.key, iv);
  cipher.setAAD(aad(ctx));
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, k.kid, iv.toString("base64url"), tag.toString("base64url"), ct.toString("base64url")].join(".");
}

/**
 * Déchiffre ; lève si la clé manque, si le chiffré a été altéré ou s'il ne correspond pas à ce
 * contexte (ligne recopiée, auteur changé en base).
 */
export function open(sealed: string, ctx: SealContext): string {
  const parts = sealed.split(".");
  if (parts.length !== 5 || parts[0] !== VERSION) throw new Error("Format de note chiffrée inconnu");
  const [, kid, ivB64, tagB64, ctB64] = parts;
  const k = allKeys().find((x) => x.kid === kid);
  if (!k) throw new NotebookCryptoUnavailableError();
  const decipher = createDecipheriv("aes-256-gcm", k.key, Buffer.from(ivB64, "base64url"));
  decipher.setAAD(aad(ctx));
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ctB64, "base64url")), decipher.final()]).toString("utf8");
}

/** Comme `open`, mais rend `null` pour un chiffré illisible (affiché « Note illisible »). */
export function openOrNull(sealed: string, ctx: SealContext): string | null {
  try {
    return open(sealed, ctx);
  } catch {
    return null;
  }
}
