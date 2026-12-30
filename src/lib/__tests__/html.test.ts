/** Tests — un texte libre (nom saisi sur un formulaire public) reste du texte dans les emails. */
import { describe, it, expect, vi } from "vitest";
import { escapeFields, escapeHtml } from "../html";
import { buildBergerNotifEmail, buildConfirmationEmail, buildInactivityEmail, buildRelanceEmail } from "@/modules/integration/services/family-service";
import { buildMsdpCounselorNotifEmail, buildMsdpInactivityEmail } from "@/modules/care/services/followups";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/auth", () => ({}));
vi.mock("@/lib/notifications", () => ({ createNotification: vi.fn(), notifyUsers: vi.fn() }));

const BAD = '<a href="https://x.example">Awa</a>';

describe("escapeHtml, escapeFields", () => {
  it("échappe les cinq caractères, et seulement les textes", () => {
    expect(escapeHtml(`<b a="1">l'&`)).toBe("&lt;b a=&quot;1&quot;&gt;l&#x27;&amp;");
    expect(escapeFields({ a: "<", n: 3, z: null, b: true })).toEqual({ a: "&lt;", n: 3, z: null, b: true });
  });
});

describe("gabarits d'emails", () => {
  const base = { churchName: "ICC", personName: BAD, status: "SUBMITTED", link: "/x", appUrl: "https://k.example" };
  it.each([
    ["confirmation", buildConfirmationEmail({ firstName: BAD, churchName: "ICC", suggestedFamilyName: null, pastoralCare: false })],
    ["berger", buildBergerNotifEmail({ bergerName: "B", firstName: BAD, lastName: BAD, familyName: BAD, requestId: "r", appUrl: "https://k.example" })],
    ["inactivité", buildInactivityEmail({ ...base, daysSince: 8 })],
    ["relance", buildRelanceEmail(base)],
    ["relance mission", buildRelanceEmail({ ...base, status: "WAITING_MISSION" })],
    ["conseiller MSDP", buildMsdpCounselorNotifEmail({ counselorName: BAD, personName: BAD, followUpId: "f", appUrl: "https://k.example" })],
    ["inactivité MSDP", buildMsdpInactivityEmail({ ...base, daysSince: 8 })],
  ])("%s : aucun balisage saisi", (_name, html) => {
    expect(html).not.toContain("https://x.example\"");
    expect(html).toContain("&lt;a href=");
  });
});
