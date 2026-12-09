/**
 * Lecture de codes-barres de livres depuis la caméra arrière (spec 097, lots 6 et 8f) : EAN-13,
 * EAN-8, UPC-A, Code 128. `BarcodeDetector` quand le navigateur sait lire ces formats, et
 * `@zxing/library` chargé à la demande (Safari iOS, ordinateurs) — aussi en renfort du détecteur
 * natif quand celui-ci ne trouve rien. Renvoie une fonction d'arrêt.
 *
 * Lot 8f (« la caméra se lance mais ne lit rien ») : l'image d'une caméra réelle est terne et
 * bruitée (salle peu éclairée), et le livre est souvent tenu de travers. Le décodage logiciel
 * travaille donc sur une image en niveaux de gris **contrastée** (`luminance`) et **lissée dans le
 * sens des barres** (`smoothAlong`), essaie aussi l'image **tournée d'un quart de tour**
 * (`rotate90`) et alterne deux méthodes de seuillage. Le code lu passe ensuite par la clé de
 * contrôle EAN (`isValidBarcode`) : un code mal lu n'est jamais émis.
 */

interface Detector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = (new (options: { formats: string[] }) => Detector) & { getSupportedFormats?: () => Promise<string[]> };

const FORMATS = ["ean_13", "ean_8", "upc_a", "code_128"];
/** Le même code tenu devant la caméra n'est relu qu'après ce délai. */
export const SAME_CODE_COOLDOWN_MS = 1500;

/** Clé de contrôle EAN-13 / EAN-8 / UPC-A (12 chiffres) ; les autres codes passent tels quels. */
export function isValidBarcode(code: string): boolean {
  if (!/^\d+$/.test(code)) return code.length >= 4;
  if (![8, 12, 13].includes(code.length)) return code.length >= 4;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((a, d, i) => a + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** Anti-rebond : renvoie vrai si `code` doit être émis à l'instant `now`. */
export function debouncer(cooldownMs = SAME_CODE_COOLDOWN_MS) {
  let last = "";
  let lastAt = 0;
  return (code: string, now = Date.now()) => {
    if (code === last && now - lastAt < cooldownMs) return false;
    last = code;
    lastAt = now;
    return true;
  };
}

/**
 * Niveaux de gris d'une image RGBA, contraste étiré entre le 2e et le 98e centile : une image
 * terne (lumière faible, papier glacé) retrouve des barres franches. Pure, testée.
 */
export function luminance(rgba: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const n = width * height;
  const out = new Uint8ClampedArray(n);
  const hist = new Uint32Array(256);
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const y = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
    out[i] = y;
    hist[y]++;
  }
  const cut = Math.floor(n * 0.02);
  let lo = 0;
  for (let acc = 0; lo < 255 && acc + hist[lo] <= cut; lo++) acc += hist[lo];
  let hi = 255;
  for (let acc = 0; hi > 0 && acc + hist[hi] <= cut; hi--) acc += hist[hi];
  if (hi - lo < 16) return out; // image uniforme : rien à étirer
  const k = 255 / (hi - lo);
  for (let i = 0; i < n; i++) out[i] = (out[i] - lo) * k;
  return out;
}

/** Image de luminance tournée d'un quart de tour (sens horaire) : largeur et hauteur s'échangent. Pure. */
export function rotate90(lum: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) out[x * height + (height - 1 - y)] = lum[y * width + x];
  }
  return out;
}

/**
 * Moyenne glissante dans le sens des barres (`vertical` : le long des colonnes). Les barres d'un
 * code sont des traits droits : les lisser dans leur longueur efface le grain d'une image prise en
 * lumière faible sans les élargir. Pure.
 */
export function smoothAlong(lum: Uint8ClampedArray, width: number, height: number, vertical: boolean, radius = 3): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height);
  const lines = vertical ? width : height;
  const len = vertical ? height : width;
  const at = (line: number, i: number) => (vertical ? i * width + line : line * width + i);
  for (let line = 0; line < lines; line++) {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < Math.min(radius, len); i++) {
      sum += lum[at(line, i)];
      count++;
    }
    for (let i = 0; i < len; i++) {
      const add = i + radius;
      if (add < len) {
        sum += lum[at(line, add)];
        count++;
      }
      const drop = i - radius - 1;
      if (drop >= 0) {
        sum -= lum[at(line, drop)];
        count--;
      }
      out[at(line, i)] = sum / count;
    }
  }
  return out;
}

async function nativeDetector(): Promise<Detector | null> {
  const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (!Ctor) return null;
  try {
    const supported = (await Ctor.getSupportedFormats?.()) ?? FORMATS;
    const formats = FORMATS.filter((f) => supported.includes(f));
    return formats.length ? new Ctor({ formats }) : null;
  } catch {
    return null;
  }
}

type Decoder = (lum: Uint8ClampedArray, width: number, height: number, attempt: number) => string | null;

/** Décodeur logiciel (zxing) : image droite puis tournée, seuillage local ou global en alternance. */
async function softwareDecoder(): Promise<Decoder> {
  const lib = await import("@zxing/library");
  const hints = new Map();
  hints.set(lib.DecodeHintType.POSSIBLE_FORMATS, [lib.BarcodeFormat.EAN_13, lib.BarcodeFormat.EAN_8, lib.BarcodeFormat.UPC_A, lib.BarcodeFormat.CODE_128]);
  hints.set(lib.DecodeHintType.TRY_HARDER, true);
  const reader = new lib.MultiFormatReader();
  reader.setHints(hints);
  const read = (lum: Uint8ClampedArray, w: number, h: number, global: boolean) => {
    try {
      const source = new lib.RGBLuminanceSource(lum, w, h);
      const binarizer = global ? new lib.GlobalHistogramBinarizer(source) : new lib.HybridBinarizer(source);
      // Les réglages sont repassés à chaque lecture : `decode(image)` seul les efface (zxing),
      // et la lecture perdait alors « TRY_HARDER » et la liste des formats.
      return reader.decode(new lib.BinaryBitmap(binarizer), hints).getText();
    } catch {
      return null;
    }
  };
  // Quatre essais en alternance, d'une image à l'autre : lissée ou brute (un lissage large efface le
  // grain mais abîme un code incliné), seuillage local ou global ; chacun droit puis tourné.
  return (lum, w, h, attempt) => {
    const smooth = attempt % 2 === 0;
    const global = Math.floor(attempt / 2) % 2 === 1;
    const straight = smooth ? smoothAlong(lum, w, h, true, SMOOTH_RADIUS) : lum;
    const found = read(straight, w, h, global);
    if (found) return found;
    const across = smooth ? smoothAlong(lum, w, h, false, SMOOTH_RADIUS) : lum;
    return read(rotate90(across, w, h), h, w, global);
  };
}

/** Rayon du lissage le long des barres (17 lignes) : assez pour le grain d'une salle sombre. */
const SMOOTH_RADIUS = 8;

/** Largeur maximale analysée : au-delà, le décodage ralentit sans lire mieux. */
const MAX_DECODE_WIDTH = 1280;

/** Mise au point continue quand l'appareil la propose (sinon la caméra reste parfois floue de près). */
async function preferContinuousFocus(track: MediaStreamTrack | undefined) {
  try {
    const caps = track?.getCapabilities?.() as { focusMode?: string[] } | undefined;
    if (track && caps?.focusMode?.includes("continuous")) {
      await track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] });
    }
  } catch {
    // réglage refusé : on garde celui de l'appareil
  }
}

export async function startBarcodeScanner(video: HTMLVideoElement, onCode: (code: string) => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    audio: false,
  });
  video.setAttribute("playsinline", "true");
  video.muted = true;
  video.srcObject = stream;
  await video.play();
  await preferContinuousFocus(stream.getVideoTracks()[0]);

  const detector = await nativeDetector();
  // Sans détecteur natif, zxing tout de suite ; avec, chargé seulement s'il ne trouve rien.
  let software: Decoder | null = detector ? null : await softwareDecoder();
  let loading = false;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const shouldEmit = debouncer();
  let stopped = false;
  let attempt = 0;

  function decodeFrame(): string | null {
    if (!software || !ctx || !video.videoWidth) return null;
    const scale = Math.min(1, MAX_DECODE_WIDTH / video.videoWidth);
    const w = Math.round(video.videoWidth * scale);
    const h = Math.round(video.videoHeight * scale);
    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(video, 0, 0, w, h);
    return software(luminance(ctx.getImageData(0, 0, w, h).data, w, h), w, h, attempt);
  }

  async function tick() {
    if (stopped) return;
    attempt++;
    try {
      if (video.readyState >= 2) {
        let code: string | null = null;
        if (detector) code = (await detector.detect(video))[0]?.rawValue ?? null;
        // Renfort : une image sur quatre passe aussi par zxing quand le détecteur natif ne lit rien.
        if (!code && (!detector || attempt % 4 === 0)) {
          if (!software && !loading) {
            loading = true;
            void softwareDecoder().then((d) => (software = d)).catch(() => undefined);
          }
          code = decodeFrame();
        }
        if (code && isValidBarcode(code) && shouldEmit(code)) onCode(code);
      }
    } catch {
      // image illisible : on continue
    }
    if (!stopped) setTimeout(tick, detector ? 150 : 200);
  }
  void tick();

  return () => {
    stopped = true;
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
  };
}
