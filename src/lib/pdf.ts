/** Un PDF se reconnaît à son **contenu** (`%PDF`), jamais à son nom ni au type annoncé. */
export const PDF_MAX_BYTES = 10 * 1024 * 1024;

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46];

export const isPdf = (bytes: Uint8Array): boolean => PDF_MAGIC.every((b, i) => bytes[i] === b);
