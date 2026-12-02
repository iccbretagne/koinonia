import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const file = path.join(process.cwd(), "public/outils/koinonia-export-photos.ps1");
const raw = readFileSync(file);
const text = raw.toString("utf8");

describe("script PowerShell d'export de photos (spec 096)", () => {
  it("est en UTF-8 avec BOM", () => {
    expect([...raw.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });

  it("utilise uniquement des fins de ligne CRLF", () => {
    expect(text.includes("\r\n")).toBe(true);
    expect(/(?<!\r)\n/.test(text)).toBe(false);
  });

  it("ne télécharge, n'écrit et ne signe qu'avec -Appliquer (simulation sinon)", () => {
    expect(text).toContain("[switch]$Appliquer");
    const simulation = text.indexOf("if (-not $Appliquer)");
    expect(simulation).toBeGreaterThan(-1);
    const apres = text.slice(simulation);
    const premierSign = text.indexOf("/api/media/export/sign");
    const premierDone = text.indexOf("/api/media/export/done");
    expect(premierSign).toBeGreaterThan(simulation);
    expect(premierDone).toBeGreaterThan(simulation);
    for (const ecriture of ["CreateDirectory", "AppendAllText", "WriteAllText", "Move-Item"]) {
      expect(text.indexOf(ecriture)).toBeGreaterThan(simulation);
      expect(apres).toContain(ecriture);
    }
    // la liste (lecture) précède la simulation
    expect(text.indexOf("/api/media/export/list")).toBeLessThan(simulation);
  });

  it("demande le ticket kme_ (même en simulation) avant tout appel", () => {
    const ticket = text.indexOf("$env:KOINONIA_TICKET");
    expect(ticket).toBeGreaterThan(-1);
    expect(ticket).toBeLessThan(text.indexOf("/api/media/export/list"));
    expect(text).toContain("StartsWith('kme_')");
    expect(text).toContain("AsSecureString");
  });

  it("ne sort jamais le ticket (fichier, écran, journal)", () => {
    const interdits = /\b(Out-File|Add-Content|Set-Content|Write-Host|Write-Output|Export-Csv|Start-Transcript)\b/i;
    const jeton = /\$(env:KOINONIA_TICKET|\w*ticket\w*|Jeton|auth)\b/i;
    const fautives = text.split("\r\n").filter((l) => interdits.test(l) && jeton.test(l));
    expect(fautives).toEqual([]);
    expect(text).not.toMatch(/Start-Transcript/i);
    expect(text).toContain("$env:KOINONIA_TICKET = $null");
  });

  it("reste compatible Windows PowerShell 5.1", () => {
    const code = text.replace(/<#[\s\S]*?#>/, "");
    expect(code).not.toMatch(/\?\?/);
    expect(code).not.toMatch(/\?\./);
    expect(code).not.toMatch(/-Parallel/);
    expect(code).not.toMatch(/-AsHashtable/);
    expect(code).not.toMatch(/`u\{?[0-9a-f]/i);
    expect(code).not.toMatch(/\bpwsh\b/);
  });

  it("lit les chemins littéralement et force TLS 1.2", () => {
    expect(text).toContain("-LiteralPath");
    expect(text).not.toMatch(/\s-Path\s/);
    expect(text).toContain("Tls12");
    expect(text).toContain("UseBasicParsing");
  });

  it("n'associe pas Split-Path -LiteralPath à -Parent (jeux de paramètres incompatibles en 5.1)", () => {
    expect(text).not.toMatch(/Split-Path[^\n]*-LiteralPath[^\n]*-Parent/);
    expect(text).not.toMatch(/Split-Path[^\n]*-Parent[^\n]*-LiteralPath/);
  });

  it("écrit dans un .part puis renomme, sans jamais écraser", () => {
    expect(text).toContain("'.part'");
    expect(text).toMatch(/Move-Item -LiteralPath \$part -Destination \$chemin\r?\n/);
    expect(text).not.toMatch(/Move-Item[^\n]*-Force/);
    expect(text).toContain("Reserve-Nom");
  });

  it("nettoie les noms Windows (caractères, noms réservés, NFC)", () => {
    expect(text).toContain("function ConvertTo-NomFichier");
    expect(text).toContain("CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]");
    expect(text).toContain("Normalize");
  });

  it("tient un journal fichier;statut;motif;photoId;sha256 et sort en code 2 sur arrêt global", () => {
    expect(text).toContain("fichier;statut;motif;photoId;sha256");
    for (const statut of ["écrite", "déjà présente", "indisponible", "erreur"]) expect(text).toContain(`'${statut}'`);
    expect(text).toContain("$codeSortie = 2");
    expect(text).toContain("exit $codeSortie");
  });
});
