/**
 * Lecture de codes-barres de livres depuis la caméra arrière (spec 097, lot 6) : EAN-13, EAN-8,
 * UPC-A, Code 128. `BarcodeDetector` quand le navigateur sait lire ces formats, sinon
 * `@zxing/library` chargé à la demande (Safari iOS). Renvoie une fonction d'arrêt.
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

export async function startBarcodeScanner(video: HTMLVideoElement, onCode: (code: string) => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
  video.srcObject = stream;
  video.setAttribute("playsinline", "true");
  await video.play();

  const detector = await nativeDetector();
  let zxing: { decode: (canvas: HTMLCanvasElement) => string | null } | null = null;
  if (!detector) {
    const lib = await import("@zxing/library");
    const hints = new Map();
    hints.set(lib.DecodeHintType.POSSIBLE_FORMATS, [lib.BarcodeFormat.EAN_13, lib.BarcodeFormat.EAN_8, lib.BarcodeFormat.UPC_A, lib.BarcodeFormat.CODE_128]);
    hints.set(lib.DecodeHintType.TRY_HARDER, true);
    const reader = new lib.MultiFormatReader();
    reader.setHints(hints);
    zxing = {
      decode: (canvas) => {
        try {
          const bitmap = new lib.BinaryBitmap(new lib.HybridBinarizer(new lib.HTMLCanvasElementLuminanceSource(canvas)));
          return reader.decode(bitmap).getText();
        } catch {
          return null;
        }
      },
    };
  }
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const shouldEmit = debouncer();
  let stopped = false;

  async function tick() {
    if (stopped) return;
    try {
      if (video.readyState >= 2) {
        let code: string | null = null;
        if (detector) {
          code = (await detector.detect(video))[0]?.rawValue ?? null;
        } else if (zxing && ctx) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0);
          code = zxing.decode(canvas);
        }
        if (code && isValidBarcode(code) && shouldEmit(code)) onCode(code);
      }
    } catch {
      // image illisible : on continue
    }
    setTimeout(tick, detector ? 150 : 250);
  }
  void tick();

  return () => {
    stopped = true;
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
  };
}
