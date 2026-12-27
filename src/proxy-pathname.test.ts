import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";
import { PATHNAME_HEADER } from "./lib/request-pathname";

/** En-têtes transmis à l'application (convention de `NextResponse.next({ request })`). */
const forwarded = (path: string) => {
  const res = proxy(
    new NextRequest(`http://localhost${path}`, { headers: { host: "localhost", cookie: "authjs.session-token=x", [PATHNAME_HEADER]: "/api/bookshop/forge" } })
  );
  return res.headers.get(`x-middleware-request-${PATHNAME_HEADER}`);
};

describe("adresse transmise à auth()", () => {
  it("vient toujours du proxy, sur une page comme sur une API", () => {
    expect(forwarded("/api/members")).toBe("/api/members");
    expect(forwarded("/accueil")).toBe("/accueil");
    expect(forwarded("/accueil.png")).toBeNull();
  });
});
