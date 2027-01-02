import { describe, expect, it } from "vitest";
import type { Session } from "next-auth";
import type { Role } from "@/generated/prisma/client";
import { assertCanManageMinistries, managedMinistryIds } from "@/lib/ministry-management";

const role = (r: Role, ministryId: string | null = null, churchId = "c1") => ({
  id: `${churchId}-${r}`, churchId, role: r, ministryId, church: { id: churchId, name: churchId, slug: churchId }, departments: [],
});
const session = (churchRoles: ReturnType<typeof role>[], isSuperAdmin = false) => ({ user: { isSuperAdmin, churchRoles } }) as unknown as Session;

describe("managedMinistryIds : le droit le plus large l'emporte", () => {
  it.each([
    ["Super Admin aussi Ministre", session([role("MINISTER", "m1")], true)],
    ["Super Admin aussi Responsable", session([role("DEPARTMENT_HEAD")], true)],
    ["Super Admin sans rôle", session([], true)],
    ["Admin aussi Ministre", session([role("MINISTER", "m1"), role("ADMIN")])],
  ])("%s : aucune restriction", (_label, s) => {
    expect(managedMinistryIds(s, "c1")).toBeNull();
    expect(() => assertCanManageMinistries(s, "c1")).not.toThrow();
  });

  it("Ministre : ses ministères, et pas la gestion des ministères", () => {
    const s = session([role("MINISTER", "m1"), role("SECRETARY")]);
    expect(managedMinistryIds(s, "c1")).toEqual(["m1"]);
    expect(() => assertCanManageMinistries(s, "c1")).toThrow(/administration/);
  });

  it("un rôle Admin dans une autre église ne compte pas", () => {
    const s = session([role("MINISTER", "m1"), role("ADMIN", null, "c2")]);
    expect(managedMinistryIds(s, "c1")).toEqual(["m1"]);
  });
});
