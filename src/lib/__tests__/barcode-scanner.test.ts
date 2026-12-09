import { describe, expect, it } from "vitest";
import { luminance, rotate90, smoothAlong } from "../barcode-scanner";

/** Image RGBA en niveaux de gris à partir d'une grille de valeurs. */
const rgba = (rows: number[][]) => new Uint8ClampedArray(rows.flat().flatMap((v) => [v, v, v, 255]));

describe("préparation de l'image pour le décodage (spec 097, lot 8f)", () => {
  it("étire le contraste d'une image terne entre 0 et 255", () => {
    const rows = Array.from({ length: 10 }, () => Array.from({ length: 10 }, (_, x) => (x < 5 ? 100 : 140)));
    const out = luminance(rgba(rows), 10, 10);
    expect(Math.min(...out)).toBe(0);
    expect(Math.max(...out)).toBe(255);
  });

  it("laisse une image uniforme telle quelle", () => {
    const out = luminance(rgba([[90, 90], [90, 92]]), 2, 2);
    expect([...out]).toEqual([90, 90, 90, 92]);
  });

  it("tourne d'un quart de tour dans le sens horaire", () => {
    // 1 2 3        4 1
    // 4 5 6   ⇒    5 2
    //              6 3
    expect([...rotate90(new Uint8ClampedArray([1, 2, 3, 4, 5, 6]), 3, 2)]).toEqual([4, 1, 5, 2, 6, 3]);
  });

  it("lisse le long des barres sans les élargir", () => {
    // Deux colonnes (barre noire, fond blanc) avec du grain : le lissage vertical efface le grain,
    // la frontière entre colonnes reste nette.
    const lum = new Uint8ClampedArray([0, 255, 40, 215, 0, 255, 40, 215]);
    const v = smoothAlong(lum, 2, 4, true, 1);
    for (let y = 0; y < 4; y++) {
      expect(v[y * 2]).toBeLessThan(30);
      expect(v[y * 2 + 1]).toBeGreaterThan(225);
    }
    // Le long des lignes, il mélange au contraire les deux colonnes.
    expect(smoothAlong(lum, 2, 4, false, 1)[0]).toBeGreaterThan(100);
  });
});
