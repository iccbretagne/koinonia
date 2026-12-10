/* eslint-disable jsx-a11y/alt-text -- <Image> de react-pdf n'est pas une balise HTML : pas d'attribut alt dans un PDF */
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { type ApplicationSheet, type SheetSection } from "./sheet";

/**
 * Fiche de candidature en PDF (spec 077), reprise de la mise en page proposée par Jenny
 * (`FichePDF`). Générée à la demande depuis la plateforme, jamais envoyée en pièce jointe.
 * Depuis la spec 103, le contenu vient du modèle de fiche (`sheet.ts`), même mise en page.
 */

// Couleurs d'impression (le PDF ne suit pas le thème de l'interface)
const ACCENT = "#5B3A8C";
const ACCENT_SOFT = "#F3EFF8";
const INK = "#1F1B2D";
const MUTED = "#6B6880";
const LINE = "#E4E0EC";

const styles = StyleSheet.create({
  page: { padding: 32, paddingBottom: 56, fontSize: 10, fontFamily: "Helvetica", color: INK },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 12,
    borderBottom: `2pt solid ${ACCENT}`,
    marginBottom: 16,
  },
  brand: { flexDirection: "row", alignItems: "center" },
  logo: { height: 36, maxWidth: 120, marginRight: 12, objectFit: "contain" },
  title: { fontSize: 18, fontFamily: "Helvetica-Bold" },
  subtitle: { fontSize: 8.5, color: MUTED, marginTop: 2 },
  received: { fontSize: 8.5, color: MUTED, textAlign: "right" },
  idCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: ACCENT_SOFT,
    borderRadius: 10,
    padding: 16,
    marginBottom: 14,
  },
  idInfo: { flex: 1, paddingRight: 16, justifyContent: "center" },
  idName: { fontSize: 20, fontFamily: "Helvetica-Bold", color: ACCENT, marginBottom: 12 },
  idItem: { width: "50%", marginBottom: 8 },
  photo: { width: 104, height: 138, objectFit: "cover", borderRadius: 8, border: "2pt solid #FFFFFF" },
  section: { marginBottom: 14 },
  sectionHeader: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  sectionBar: { width: 4, height: 14, backgroundColor: ACCENT, borderRadius: 2, marginRight: 8 },
  sectionTitle: {
    fontSize: 10.5,
    fontFamily: "Helvetica-Bold",
    textTransform: "uppercase",
    letterSpacing: 1,
    color: ACCENT,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", borderTop: `0.5pt solid ${LINE}` },
  cell: { width: "50%", paddingVertical: 6, paddingRight: 10, borderBottom: `0.5pt solid ${LINE}` },
  cellFull: { width: "100%", paddingVertical: 6, borderBottom: `0.5pt solid ${LINE}` },
  label: { fontSize: 7.5, textTransform: "uppercase", letterSpacing: 0.6, color: MUTED, marginBottom: 2 },
  value: { fontSize: 10, lineHeight: 1.4 },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 32,
    right: 32,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: MUTED,
    borderTop: `0.5pt solid ${LINE}`,
    paddingTop: 6,
  },
});

export type PdfChurch = { name: string; logo: Buffer | null };

const day = (d: Date) => d.toLocaleDateString("fr-FR", { timeZone: "UTC" });

function Section({ section }: Readonly<{ section: SheetSection }>) {
  return (
    <View style={styles.section} wrap={false}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionBar} />
        <Text style={styles.sectionTitle}>{section.title}</Text>
      </View>
      <View style={styles.grid}>
        {section.items.map((i, n) => (
          <View key={`${n}-${i.label}`} style={i.wide ? styles.cellFull : styles.cell}>
            <Text style={styles.label}>{i.label}</Text>
            <Text style={styles.value}>{i.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function ApplicationPdf({
  sheet,
  receivedAt,
  photo,
  church,
}: Readonly<{ sheet: ApplicationSheet; receivedAt: Date; photo: Buffer; church: PdfChurch }>) {
  return (
    <Document title={`Fiche de candidature - ${sheet.firstName} ${sheet.lastName}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View style={styles.brand}>
            {church.logo && <Image style={styles.logo} src={{ data: church.logo, format: "png" }} />}
            <View>
              <Text style={styles.title}>Fiche de candidature</Text>
              <Text style={styles.subtitle}>Candidature au service — {church.name}</Text>
            </View>
          </View>
          <Text style={styles.received}>Reçue le {day(receivedAt)}</Text>
        </View>

        <View style={styles.idCard} wrap={false}>
          <View style={styles.idInfo}>
            <Text style={styles.idName}>
              {sheet.firstName} {sheet.lastName}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {sheet.identity.map((i, n) => (
                <View key={`${n}-${i.label}`} style={styles.idItem}>
                  <Text style={styles.label}>{i.label}</Text>
                  <Text style={styles.value}>{i.value}</Text>
                </View>
              ))}
            </View>
          </View>
          <Image style={styles.photo} src={{ data: photo, format: "jpg" }} />
        </View>

        {sheet.sections.map((section, n) => (
          <Section key={`${n}-${section.title}`} section={section} />
        ))}

        <View style={styles.footer} fixed>
          <Text>Document confidentiel — {church.name}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/**
 * PDF de la fiche (spec 103) : rendu du modèle de fiche calculé pour le PDF (`audience: "pdf"`,
 * questions décochées « Afficher dans le PDF » exclues).
 */
export async function renderApplicationPdf(sheet: ApplicationSheet, receivedAt: Date, photo: Buffer, church: PdfChurch): Promise<Buffer> {
  return renderToBuffer(<ApplicationPdf sheet={sheet} receivedAt={receivedAt} photo={photo} church={church} />);
}
