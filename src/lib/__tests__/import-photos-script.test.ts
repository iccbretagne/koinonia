import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const file = path.join(process.cwd(), "public/outils/koinonia-import-photos.ps1");
const raw = readFileSync(file);
const text = raw.toString("utf8");

describe("script PowerShell d'import de photos (spec 095)", () => {
  it("est en UTF-8 avec BOM", () => {
    expect([...raw.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });

  it("utilise uniquement des fins de ligne CRLF", () => {
    expect(text.includes("\r\n")).toBe(true);
    expect(/(?<!\r)\n/.test(text)).toBe(false);
  });

  it("n'envoie qu'avec -Appliquer (simulation sinon)", () => {
    expect(text).toContain("[switch]$Appliquer");
    const simulation = text.indexOf("if (-not $Appliquer)");
    const premierAppel = text.indexOf("Invoke-WebRequest", simulation);
    const ticket = text.indexOf("$env:KOINONIA_TICKET", simulation);
    expect(simulation).toBeGreaterThan(-1);
    expect(text.slice(simulation, ticket)).toContain("return");
    expect(simulation).toBeLessThan(ticket);
    expect(simulation).toBeLessThan(premierAppel);
  });

  it("ne sort jamais le ticket (fichier, écran, journal)", () => {
    const interdits = /\b(Out-File|Add-Content|Set-Content|Write-Host|Write-Output|Export-Csv|Start-Transcript)\b/i;
    const jeton = /\$(env:KOINONIA_TICKET|\w*ticket\w*|Jeton)\b/i;
    const fautives = text.split("\r\n").filter((l) => interdits.test(l) && jeton.test(l));
    expect(fautives).toEqual([]);
    expect(text).not.toMatch(/Start-Transcript/i);
  });

  it("reste compatible Windows PowerShell 5.1", () => {
    const code = text.replace(/<#[\s\S]*?#>/, "");
    expect(code).not.toMatch(/\?\?/);
    expect(code).not.toMatch(/\?\./);
    expect(code).not.toMatch(/-Parallel/);
    expect(code).not.toMatch(/-AsHashtable/);
  });

  it("lit les chemins littéralement et force TLS 1.2", () => {
    expect(text).toContain("-LiteralPath");
    expect(text).not.toMatch(/\s-Path\s/);
    expect(text).toContain("Tls12");
    expect(text).toContain("UseBasicParsing");
  });

  it("n'associe pas Split-Path -LiteralPath à -Parent (jeux de paramètres incompatibles en 5.1)", () => {
    expect(text).not.toMatch(/Split-Path[^\n]*-LiteralPath[^\n]*-Parent/);
  });
});
