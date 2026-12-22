import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { getNotebookAccess, isNotebookAllowed, listNotebookContacts } from "@/modules/care";
import { Alert, PageHeader } from "@/components/ui";
import NotebookClient from "./NotebookClient";

/**
 * « Mes entretiens » (spec 105, ADR-0039) : carnet de notes d'entretien pastoral, lu par son
 * seul auteur. Aucune permission de rôle ne l'ouvre : sans carnet possible, la page n'existe pas.
 */
export default async function NotebookPage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) notFound();

  const access = await getNotebookAccess(session, churchId);
  if (!isNotebookAllowed(access)) notFound();
  const contacts = access.available ? await listNotebookContacts(session, churchId) : [];

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        className="mb-4"
        title="Mes entretiens"
        description="Vos notes d'entretien pastoral, par personne accompagnée."
      />
      <p className="mb-4 flex items-start gap-2 text-sm text-ink-muted">
        <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
        <span>
          Vous seul lisez ce carnet : ni l&apos;administration de l&apos;église ni celle de la plateforme n&apos;y ont
          accès. Les noms et le contenu des notes sont chiffrés.
        </span>
      </p>
      {access.available ? (
        <NotebookClient
          churchId={churchId}
          canCreate={access.canCreate}
          contacts={contacts}
        />
      ) : (
        <Alert tone="warning" title="Carnet indisponible">
          Le chiffrement des notes n&apos;est pas configuré sur cette instance. Contactez l&apos;administrateur du serveur.
        </Alert>
      )}
    </div>
  );
}
