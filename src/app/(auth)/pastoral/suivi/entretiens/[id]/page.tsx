import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { ApiError } from "@/lib/api-utils";
import { getNotebookContact, getNotebookAccess } from "@/modules/care";
import ContactClient from "./ContactClient";

/**
 * Notes d'entretien d'une personne du carnet (spec 105). Lue par son seul auteur : toute autre
 * session, quel que soit son rôle, reçoit la page introuvable.
 */
export default async function NotebookContactPage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  const session = await requireAuth();
  let contact;
  try {
    contact = await getNotebookContact(session, id);
  } catch (e) {
    if (e instanceof ApiError && (e.statusCode === 404 || e.statusCode === 503)) notFound();
    throw e;
  }
  const access = await getNotebookAccess(session, contact.churchId);
  return <ContactClient contact={contact} canTransmit={access.canCreate} />;
}
