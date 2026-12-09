/**
 * Tests — spec 094 : consentement obligatoire, intention (seulement si le réglage est actif),
 * aucune adresse ni géocodage pour DISCOVER/ACCOMPANY, confirmation neutre.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: vi.fn().mockResolvedValue(true) }));

const mockGeocodeAddress = vi.fn();
const mockFindFamilyByCoords = vi.fn();
vi.mock("@/lib/family-geo", () => ({
  geocodeAddress: (...args: unknown[]) => mockGeocodeAddress(...args),
  findFamilyByCoords: (...args: unknown[]) => mockFindFamilyByCoords(...args),
}));

const mockSendEmail = vi.fn();
vi.mock("@/lib/email", () => ({ sendEmail: (...args: unknown[]) => mockSendEmail(...args) }));

const mockSettings = vi.fn();
const mockConfirmationEmail = vi.fn((..._args: unknown[]) => "<p>ok</p>");
const mockSubmitDraft = vi.fn();
vi.mock("@/modules/integration", async () => {
  const { z } = await import("zod");
  return {
    requireIntegrationAccess: vi.fn(),
    buildConfirmationEmail: (...args: unknown[]) => mockConfirmationEmail(...args),
    contactConsentSchema: z.enum(["NOW", "LATER"]).default("NOW"),
    initialRequestStatusData: () => ({ status: "SUBMITTED", waitingFrom: null, waitingSince: null }),
    integrationBus: { emit: vi.fn().mockResolvedValue(undefined) },
    notifyIntegrationTeamNewRequest: vi.fn().mockResolvedValue(undefined),
    openTracks: (i: { firstVisit?: boolean | null; salvationCall: boolean }) => ({
      integration: !(i.salvationCall && i.firstVisit === false),
      msdp: i.salvationCall,
    }),
    welcomeEvents: vi.fn().mockResolvedValue([]),
    pickWelcomeEvent: () => null,
    submitDraft: (...args: unknown[]) => mockSubmitDraft(...args),
    getIntegrationSettings: (...args: unknown[]) => mockSettings(...args),
    isFamilylessIntention: (i: unknown) => i === "DISCOVER" || i === "ACCOMPANY",
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { POST } = await import("../route");

const base = {
  firstName: "Jean",
  lastName: "Dupont",
  email: "jean@example.org",
  phone: "0600000000",
  address: "1 rue de l'Église, Rennes",
  ageRange: "ADULT",
  churchStatus: "VISITOR",
  contactConsent: "NOW",
  dataConsent: true,
  churchId: "church-1",
  turnstileToken: "tok",
};

let ip = 0;
function post(body: unknown) {
  ip += 1;
  return new Request("http://localhost/api/integration/requests", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `198.51.100.${ip}` },
    body: JSON.stringify(body),
  });
}

function createdData() {
  return prismaMock.familyIntegrationRequest.create.mock.calls[0][0].data as Record<string, unknown>;
}

describe("POST /api/integration/requests — consentement et intention (spec 094)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.church.findUnique.mockResolvedValue({ id: "church-1", name: "ICC Rennes" });
    mockGeocodeAddress.mockResolvedValue({ lat: 48.1, lng: -1.6 });
    mockFindFamilyByCoords.mockResolvedValue({ familyId: 7, familyName: "Famille 7" });
    mockSendEmail.mockResolvedValue(undefined);
    mockSettings.mockResolvedValue({ intentionChoiceEnabled: false });
    prismaMock.familyIntegrationRequest.create.mockResolvedValue({ id: "fir-1" });
    prismaMock.personJourney.create.mockResolvedValue({ id: "pj-1" });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    prismaMock.$transaction.mockImplementation(async (fn: any) => fn(prismaMock));
  });

  const { dataConsent: _omit, ...withoutConsent } = base;
  it.each([
    ["absent", withoutConsent],
    ["faux", { ...base, dataConsent: false }],
    ["non booléen", { ...base, dataConsent: "true" }],
  ])("refuse sans consentement (%s), sans aucun effet de bord", async (_label, body) => {
    const res = await POST(post(body));
    expect(res.status).toBe(400);
    expect(prismaMock.familyIntegrationRequest.create).not.toHaveBeenCalled();
    expect(mockGeocodeAddress).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("ancien onglet sans consentement : 400 lisible, sans details", async () => {
    const res = await POST(post(withoutConsent));
    const json = await res.json();
    expect(res.status).toBe(400);
    expect(json.error).toBe("Rechargez la page pour accepter le traitement de vos données");
    expect(json.details).toBeUndefined();
  });

  it("enregistre la date du consentement", async () => {
    const res = await POST(post(base));
    expect(res.status).toBe(201);
    expect(createdData().dataConsentAt).toBeInstanceOf(Date);
  });

  it("réglage coupé : l'intention est ignorée, comportement historique (géocodage, famille suggérée)", async () => {
    const res = await POST(post({ ...base, intention: "DISCOVER" }));
    expect(res.status).toBe(201);
    expect(createdData().intention).toBeNull();
    expect(createdData().address).toBe(base.address);
    expect(mockGeocodeAddress).toHaveBeenCalledWith(base.address);
    expect(createdData().suggestedFamilyId).toBe(7);
    expect((await res.json()).suggestedFamilyName).toBe("Famille 7");
  });

  it("réglage actif, sans intention : null, comportement historique", async () => {
    mockSettings.mockResolvedValue({ intentionChoiceEnabled: true });
    await POST(post(base));
    expect(createdData().intention).toBeNull();
    expect(mockGeocodeAddress).toHaveBeenCalled();
  });

  it.each(["DISCOVER", "ACCOMPANY"])(
    "réglage actif, %s : aucune adresse, aucun géocodage, aucune famille suggérée, email neutre",
    async (intention) => {
      mockSettings.mockResolvedValue({ intentionChoiceEnabled: true });
      const res = await POST(post({ ...base, intention }));
      expect(res.status).toBe(201);
      const data = createdData();
      expect(data.intention).toBe(intention);
      expect(data.address).toBeNull();
      expect(data.lat).toBeNull();
      expect(data.suggestedFamilyId).toBeNull();
      expect(mockGeocodeAddress).not.toHaveBeenCalled();
      expect(mockFindFamilyByCoords).not.toHaveBeenCalled();
      expect((await res.json()).suggestedFamilyName).toBeNull();
      expect(mockConfirmationEmail).toHaveBeenCalledWith(
        expect.objectContaining({ neutral: true, suggestedFamilyName: null })
      );
    }
  );

  it("réglage actif, JOIN_FAMILY : comme aujourd'hui", async () => {
    mockSettings.mockResolvedValue({ intentionChoiceEnabled: true });
    const res = await POST(post({ ...base, intention: "JOIN_FAMILY" }));
    expect(res.status).toBe(201);
    expect(createdData().intention).toBe("JOIN_FAMILY");
    expect(mockGeocodeAddress).toHaveBeenCalled();
    expect(mockConfirmationEmail).toHaveBeenCalledWith(expect.objectContaining({ neutral: false }));
  });

  it("refuse une intention inconnue", async () => {
    const res = await POST(post({ ...base, intention: "UNKNOWN" }));
    expect(res.status).toBe(400);
  });

  it("spec 100 : formulaire par étapes — souhait pris même réglage coupé, texte libre « Autre chose »", async () => {
    const res = await POST(post({ ...base, firstVisit: true, intention: "OTHER", intentionOther: "Servir" }));
    expect(res.status).toBe(201);
    expect(createdData()).toMatchObject({ intention: "OTHER", intentionOther: "Servir", firstVisit: true, integrationTrack: true });
  });

  it("spec 100 : nouveau converti déjà connu — pas de piste Intégration, équipe d'intégration non prévenue", async () => {
    const { notifyIntegrationTeamNewRequest } = await import("@/modules/integration");
    const res = await POST(post({ ...base, firstVisit: false, salvationCall: true }));
    expect(res.status).toBe(201);
    expect(createdData()).toMatchObject({ integrationTrack: false, firstVisit: false, salvationCall: true });
    expect(notifyIntegrationTeamNewRequest).not.toHaveBeenCalled();
  });

  it("spec 100 : le brouillon est clos dans la transaction de l'envoi", async () => {
    const res = await POST(post({ ...base, firstVisit: true, draftId: "d1", draftSecret: "s" }));
    expect(res.status).toBe(201);
    expect(mockSubmitDraft).toHaveBeenCalledWith(prismaMock, { id: "d1", secret: "s", churchId: "church-1" }, expect.any(Date));
  });
});
