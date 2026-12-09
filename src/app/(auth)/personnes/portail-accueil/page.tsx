import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { PageHeader } from "@/components/ui";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { getPortal } from "@/modules/portal";
import { requirePortalEdit } from "@/modules/portal/auth";
import { portalJourneys } from "@/app/bienvenue/_journeys";
import PortalScreen from "./PortalScreen";

const appUrl = () => (process.env.APP_URL || process.env.AUTH_URL || process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/$/, "");

/** Écran du portail d'accueil (spec 094) : préparer (équipe d'intégration), publier (`publish`). */
export default async function PortalAdminPage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;
  const { access } = await requirePortalEdit(churchId).catch((error: unknown) => {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    throw error;
  });

  const church = await prisma.church.findUniqueOrThrow({ where: { id: churchId }, select: { name: true, slug: true } });
  const portal = await getPortal(churchId, session.user.id);
  const { journeys, forms } = await portalJourneys(churchId, church.slug);
  // L'adresse vient du portail, jamais du nom court courant : elle ne change pas.
  const address = `${appUrl()}/bienvenue/${portal.slug}`;
  const [qrPng, qrSvg] = await Promise.all([
    QRCode.toDataURL(address, { width: 2048, margin: 4, errorCorrectionLevel: "M" }),
    QRCode.toString(address, { type: "svg", margin: 4, errorCorrectionLevel: "M" }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="Portail des nouveaux" description="La page publique des nouveaux arrivants : contenus, adresse et QR code." />
      <PortalScreen
        initial={portal}
        churchName={church.name}
        canPublish={access.publish}
        journeys={journeys}
        forms={forms}
        address={address}
        qrPng={qrPng}
        qrSvg={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`}
      />
    </div>
  );
}
