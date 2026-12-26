import { randomBytes } from "node:crypto";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Session } from "next-auth";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));
vi.mock("@/lib/notifications", () => ({ createNotification: vi.fn() }));
vi.mock("@/lib/function-departments", () => ({ getFunctionDepartmentIds: vi.fn(async () => ["dept-msdp"]) }));
vi.mock("../services/companions", () => ({ listEligibleCompanions: vi.fn(async () => []) }));

const { logAudit } = await import("@/lib/audit");
const { createNotification } = await import("@/lib/notifications");
const { seal } = await import("../services/notebook-crypto");
const nb = await import("../services/notebook");

const churchId = "church-1";
const session = (id: string, extra: Partial<Session["user"]> = {}) =>
  ({ user: { id, name: `User ${id}`, isSuperAdmin: false, churchRoles: [], ...extra } }) as unknown as Session;

const berger = session("berger");
const superAdmin = session("sa", { isSuperAdmin: true, churchRoles: [{ churchId, role: "ADMIN" }] as never });

function contactRow(authorId = "berger", id = "c-1") {
  return {
    id,
    churchId,
    authorId,
    nameEnc: seal("Marie Kouassi", { churchId, table: "contact", id, authorId, field: "name" }),
    appointmentRequestId: null,
    msdpFollowUpId: null,
  };
}

function noteRow(authorId = "berger", id = "n-1", contactId = "c-1") {
  const base = { id, churchId, authorId };
  return {
    ...base,
    contactId,
    heldOn: new Date("2026-12-20T00:00:00Z"),
    kind: "RENDEZ_VOUS" as const,
    bodyEnc: seal("Parlé de sa famille", { ...base, table: "note", field: "body" }),
    prayerEnc: seal("Guérison", { ...base, table: "note", field: "prayer" }),
    transmittedAt: null,
    updatedAt: new Date("2026-12-20T10:00:00Z"),
    transmittedBy: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.PASTORAL_NOTES_KEY = randomBytes(32).toString("base64");
  prismaMock.pastoralProfile.findFirst.mockResolvedValue(null as never);
  prismaMock.memberUserLink.findFirst.mockResolvedValue(null as never);
  prismaMock.careCompanion.findFirst.mockResolvedValue(null as never);
  prismaMock.userChurchRole.findFirst.mockResolvedValue(null as never);
  prismaMock.pastoralNotebookContact.count.mockResolvedValue(0 as never);
});

describe("accès au carnet", () => {
  it("un profil pastoral lié peut tenir un carnet", async () => {
    prismaMock.pastoralProfile.findFirst.mockResolvedValue({ id: "p1" } as never);
    const access = await nb.getNotebookAccess(berger, churchId);
    expect(access).toEqual({ available: true, canCreate: true, hasEntries: false });
  });

  it("un accompagnant MSDP peut tenir un carnet", async () => {
    prismaMock.memberUserLink.findFirst.mockResolvedValue({ member: { departments: [{ departmentId: "dept-msdp" }] } } as never);
    expect((await nb.getNotebookAccess(session("star"), churchId)).canCreate).toBe(true);
  });

  it("un membre MSDP écarté par le référent ne peut pas", async () => {
    prismaMock.memberUserLink.findFirst.mockResolvedValue({ member: { departments: [{ departmentId: "dept-msdp" }] } } as never);
    prismaMock.careCompanion.findFirst.mockResolvedValue({ mode: "EXCLUDED" } as never);
    expect((await nb.getNotebookAccess(session("star"), churchId)).canCreate).toBe(false);
  });

  it("le Super Admin et l'Admin sans profil pastoral n'ont aucun carnet : 404", async () => {
    await expect(nb.requireNotebookAccess(superAdmin, churchId)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("un ancien berger garde l'accès à ses notes, sans pouvoir en ajouter", async () => {
    prismaMock.pastoralNotebookContact.count.mockResolvedValue(3 as never);
    await expect(nb.requireNotebookAccess(berger, churchId)).resolves.toMatchObject({ canCreate: false });
    await expect(nb.requireNotebookAccess(berger, churchId, { create: true })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("sans clé de chiffrement : 503, jamais d'écriture en clair", async () => {
    delete process.env.PASTORAL_NOTES_KEY;
    prismaMock.pastoralProfile.findFirst.mockResolvedValue({ id: "p1" } as never);
    await expect(nb.requireNotebookAccess(berger, churchId)).rejects.toMatchObject({ statusCode: 503 });
    await expect(nb.createNotebookContact(berger, { churchId, name: "X" })).rejects.toMatchObject({ statusCode: 503 });
    expect(prismaMock.pastoralNotebookContact.create).not.toHaveBeenCalled();
  });
});

describe("lecture réservée à l'auteur", () => {
  it("l'auteur lit sa fiche déchiffrée", async () => {
    prismaMock.pastoralNotebookContact.findFirst.mockResolvedValue({ ...contactRow(), notes: [noteRow()] } as never);
    const c = await nb.getNotebookContact(berger, "c-1");
    expect(c.name).toBe("Marie Kouassi");
    expect(c.notes[0]).toMatchObject({ heldOn: "2026-12-20", body: "Parlé de sa famille", prayer: "Guérison" });
    expect(prismaMock.pastoralNotebookContact.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "c-1", authorId: "berger" } })
    );
  });

  it("toute requête filtre sur l'auteur, Super Admin compris : 404", async () => {
    prismaMock.pastoralNotebookContact.findFirst.mockResolvedValue(null as never);
    prismaMock.pastoralNote.findFirst.mockResolvedValue(null as never);
    await expect(nb.getNotebookContact(superAdmin, "c-1")).rejects.toMatchObject({ statusCode: 404 });
    await expect(nb.deleteNotebookContact(superAdmin, "c-1")).rejects.toMatchObject({ statusCode: 404 });
    await expect(nb.deleteNotebookNote(superAdmin, "n-1")).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      nb.updateNotebookNote(superAdmin, "n-1", { heldOn: "2026-12-20", kind: "APPEL", body: "x", prayer: undefined })
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(prismaMock.pastoralNotebookContact.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "c-1", authorId: "sa" } })
    );
  });

  it("une ligne réattribuée en base à un autre auteur reste illisible", async () => {
    const row = { ...contactRow("berger"), authorId: "admin", notes: [{ ...noteRow("berger"), authorId: "admin" }] };
    prismaMock.pastoralNotebookContact.findFirst.mockResolvedValue(row as never);
    const c = await nb.getNotebookContact(session("admin"), "c-1");
    expect(c.name).toBe("(contenu illisible)");
    expect(c.notes[0].body).toBe("(contenu illisible)");
  });
});

describe("écriture", () => {
  it("enregistre le nom et la note chiffrés, journal sans contenu", async () => {
    prismaMock.pastoralProfile.findFirst.mockResolvedValue({ id: "p1" } as never);
    await nb.createNotebookContact(berger, { churchId, name: "Paul Atta" });
    const data = prismaMock.pastoralNotebookContact.create.mock.calls[0][0].data;
    expect(data.nameEnc).toMatch(/^v1\./);
    expect(JSON.stringify(data)).not.toContain("Paul");

    prismaMock.pastoralNotebookContact.findFirst.mockResolvedValue(contactRow() as never);
    await nb.createNotebookNote(berger, "c-1", { heldOn: "2026-12-21", kind: "VISITE", body: "Visite à l'hôpital", prayer: "Opération" });
    const note = prismaMock.pastoralNote.create.mock.calls[0][0].data;
    expect(JSON.stringify(note)).not.toMatch(/hôpital|Opération/);
    expect(note).toMatchObject({ authorId: "berger", contactId: "c-1", kind: "VISITE" });
    for (const [entry] of vi.mocked(logAudit).mock.calls) {
      expect(JSON.stringify(entry)).not.toMatch(/Paul|hôpital|Opération/);
    }
  });

  it("refuse un accompagnement qui n'est pas confié à la session", async () => {
    prismaMock.pastoralProfile.findFirst.mockResolvedValue({ id: "p1" } as never);
    prismaMock.appointmentRequest.findMany.mockResolvedValue([] as never);
    prismaMock.msdpFollowUp.findMany.mockResolvedValue([] as never);
    await expect(
      nb.createNotebookContact(berger, { churchId, source: { kind: "APPOINTMENT", id: "rdv-autrui" } })
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("transmission", () => {
  it("copie rechiffrée chez le destinataire, notification sans contenu", async () => {
    prismaMock.pastoralNote.findMany.mockResolvedValue([noteRow()] as never);
    prismaMock.pastoralNotebookContact.findFirst.mockResolvedValueOnce(contactRow() as never);
    prismaMock.pastoralProfile.findFirst.mockResolvedValue({ id: "p2" } as never);

    const res = await nb.transmitNotebookNotes(berger, { noteIds: ["n-1"], recipientUserId: "pasteur" });
    expect(res).toEqual({ count: 1 });

    const contact = prismaMock.pastoralNotebookContact.create.mock.calls[0][0].data;
    const note = prismaMock.pastoralNote.create.mock.calls[0][0].data;
    expect(contact.authorId).toBe("pasteur");
    expect(note).toMatchObject({ authorId: "pasteur", contactId: contact.id, transmittedById: "berger" });

    // Lisible par le destinataire, sous sa propre AAD.
    prismaMock.pastoralNotebookContact.findFirst.mockResolvedValue({
      ...contact,
      notes: [{ ...note, transmittedBy: { name: "User berger", displayName: null }, updatedAt: new Date() }],
    } as never);
    const read = await nb.getNotebookContact(session("pasteur"), contact.id);
    expect(read.name).toBe("Marie Kouassi");
    expect(read.notes[0]).toMatchObject({ body: "Parlé de sa famille", transmittedBy: "User berger" });

    const notif = vi.mocked(createNotification).mock.calls[0][0];
    expect(notif.userId).toBe("pasteur");
    expect(JSON.stringify(notif)).not.toMatch(/Marie|famille|Guérison/);
  });

  it("refuse un destinataire qui n'est pas accompagnant de l'église", async () => {
    prismaMock.pastoralNote.findMany.mockResolvedValue([noteRow()] as never);
    prismaMock.pastoralNotebookContact.findFirst.mockResolvedValueOnce(contactRow() as never);
    await expect(
      nb.transmitNotebookNotes(berger, { noteIds: ["n-1"], recipientUserId: "admin" })
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(prismaMock.pastoralNote.create).not.toHaveBeenCalled();
  });

  it("refuse les notes d'un autre auteur : 404", async () => {
    prismaMock.pastoralNote.findMany.mockResolvedValue([] as never);
    await expect(
      nb.transmitNotebookNotes(superAdmin, { noteIds: ["n-1"], recipientUserId: "sa2" })
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("export", () => {
  it("404 si une personne demandée n'est pas au carnet de la session", async () => {
    prismaMock.pastoralNotebookContact.findMany.mockResolvedValue([] as never);
    await expect(
      nb.exportNotebook(superAdmin, { churchId, contactIds: ["c-1"], format: "pdf" })
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(prismaMock.pastoralNotebookContact.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ["c-1"] }, authorId: "sa", churchId } })
    );
  });

  it("une personne : un PDF ; plusieurs en ZIP : une archive", async () => {
    prismaMock.church.findUnique.mockResolvedValue({ name: "ICC Rennes" } as never);
    prismaMock.pastoralNotebookContact.findMany.mockResolvedValue([{ ...contactRow(), notes: [noteRow()] }] as never);
    const one = await nb.exportNotebook(berger, { churchId, contactIds: ["c-1"], format: "pdf" });
    expect(one.contentType).toBe("application/pdf");
    expect(one.body.subarray(0, 4).toString()).toBe("%PDF");
    expect(one.filename).toMatch(/^entretiens-marie-kouassi-/);

    prismaMock.pastoralNotebookContact.findMany.mockResolvedValue([
      { ...contactRow("berger", "c-1"), notes: [noteRow()] },
      { ...contactRow("berger", "c-2"), notes: [] },
    ] as never);
    const zip = await nb.exportNotebook(berger, { churchId, contactIds: ["c-1", "c-2"], format: "zip" });
    expect(zip.contentType).toBe("application/zip");
    expect(zip.body.subarray(0, 2).toString()).toBe("PK");
  }, 30000);
});
