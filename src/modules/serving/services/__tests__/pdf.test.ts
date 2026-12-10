import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { renderApplicationPdf } from "../pdf";
import { buildApplicationSheet } from "../sheet";
import { DEFAULT_SERVING_FORM } from "../default-form";

const answers = {
  firstName: "Marie",
  lastName: "Kouassi",
  birthDate: "1995-04-12",
  profession: "Infirmière",
  maritalStatus: "MARRIED",
  childrenCount: 2,
  address: { street: "1 rue de la Paix", city: "Rennes", postalCode: "35000", country: "France" },
  phone: "0600000000",
  email: "marie@example.org",
  previousChurch: false,
  pcncTrainings: ["101"],
  hasServed: true,
  servedDepartment: "Accueil",
  availableToServe: true,
  interests: "Louange",
};

describe("renderApplicationPdf", () => {
  it("produit un PDF non vide à partir du modèle de fiche", async () => {
    const photo = await sharp({ create: { width: 60, height: 80, channels: 3, background: "#888888" } }).jpeg().toBuffer();
    const sheet = buildApplicationSheet(DEFAULT_SERVING_FORM, answers, "pdf");
    const pdf = await renderApplicationPdf(sheet, new Date("2026-10-28T10:00:00Z"), photo, { name: "ICC Rennes", logo: null });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(2000);
  }, 30_000);
});
