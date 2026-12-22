import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { PASTORAL_NOTE_KIND_LABELS } from "../schemas";
import type { NotebookNote } from "./notebook";

/**
 * Export PDF du carnet d'entretiens (spec 105) : une page de garde par personne, ses notes dans
 * l'ordre chronologique. Généré à la demande pour l'auteur seul, jamais stocké.
 */

// Couleurs d'impression (le PDF ne suit pas le thème de l'interface)
const ACCENT = "#5B3A8C";
const INK = "#1F1B2D";
const MUTED = "#6B6880";
const LINE = "#E4E0EC";

const styles = StyleSheet.create({
  page: { padding: 36, paddingBottom: 60, fontSize: 10, fontFamily: "Helvetica", color: INK },
  confidential: { fontSize: 8, color: ACCENT, fontFamily: "Helvetica-Bold", letterSpacing: 1, marginBottom: 6 },
  name: { fontSize: 18, fontFamily: "Helvetica-Bold", color: ACCENT },
  meta: { fontSize: 8.5, color: MUTED, marginTop: 3, marginBottom: 14 },
  note: { paddingVertical: 10, borderTop: `0.5pt solid ${LINE}` },
  noteHead: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  noteDate: { fontFamily: "Helvetica-Bold", fontSize: 10.5 },
  noteKind: { fontSize: 8.5, color: MUTED },
  label: { fontSize: 7.5, textTransform: "uppercase", letterSpacing: 0.6, color: MUTED, marginTop: 6, marginBottom: 2 },
  text: { lineHeight: 1.45 },
  transmitted: { fontSize: 8, color: MUTED, marginTop: 4 },
  empty: { color: MUTED, marginTop: 8 },
  footer: {
    position: "absolute",
    bottom: 26,
    left: 36,
    right: 36,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7.5,
    color: MUTED,
    borderTop: `0.5pt solid ${LINE}`,
    paddingTop: 6,
  },
});

export interface NotebookPdfPerson {
  name: string;
  notes: NotebookNote[];
}

export interface NotebookPdfMeta {
  churchName: string;
  author: string;
  period: { from: string | null; to: string | null };
  generatedAt: Date;
}

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("fr-FR", { timeZone: "UTC" });

function periodLabel(p: NotebookPdfMeta["period"]): string {
  if (p.from && p.to) return `du ${day(p.from)} au ${day(p.to)}`;
  if (p.from) return `depuis le ${day(p.from)}`;
  if (p.to) return `jusqu'au ${day(p.to)}`;
  return "toutes les notes";
}

function PersonPage({ person, meta }: Readonly<{ person: NotebookPdfPerson; meta: NotebookPdfMeta }>) {
  return (
    <Page size="A4" style={styles.page}>
      <Text style={styles.confidential}>CONFIDENTIEL — NOTES D&apos;ENTRETIEN PASTORAL</Text>
      <Text style={styles.name}>{person.name}</Text>
      <Text style={styles.meta}>
        {[meta.author, meta.churchName, periodLabel(meta.period)].filter(Boolean).join(" · ")}
      </Text>
      {person.notes.length === 0 && <Text style={styles.empty}>Aucune note sur cette période.</Text>}
      {person.notes.map((n) => (
        <View key={n.id} style={styles.note} wrap>
          <View style={styles.noteHead}>
            <Text style={styles.noteDate}>{day(n.heldOn)}</Text>
            <Text style={styles.noteKind}>{PASTORAL_NOTE_KIND_LABELS[n.kind]}</Text>
          </View>
          <Text style={styles.text}>{n.body}</Text>
          {n.prayer && (
            <>
              <Text style={styles.label}>Sujets de prière</Text>
              <Text style={styles.text}>{n.prayer}</Text>
            </>
          )}
          {n.transmittedBy && n.transmittedAt && (
            <Text style={styles.transmitted}>
              Transmise par {n.transmittedBy} le {day(n.transmittedAt)}
            </Text>
          )}
        </View>
      ))}
      <View style={styles.footer} fixed>
        <Text>Document confidentiel — ne pas diffuser</Text>
        <Text
          render={({ pageNumber, totalPages }) =>
            `Édité le ${meta.generatedAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })} · ${pageNumber}/${totalPages}`
          }
        />
      </View>
    </Page>
  );
}

export async function renderNotebookPdf(people: NotebookPdfPerson[], meta: NotebookPdfMeta): Promise<Buffer> {
  return renderToBuffer(
    <Document title="Notes d'entretien pastoral" author={meta.author}>
      {people.map((p, i) => (
        <PersonPage key={`${i}-${p.name}`} person={p} meta={meta} />
      ))}
    </Document>
  );
}
