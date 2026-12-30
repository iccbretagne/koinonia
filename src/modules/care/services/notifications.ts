import { prisma } from "@/lib/prisma";
import { createNotification, notifyDeptMembers, notifyUsers, type NotificationEmailContent } from "@/lib/notifications";
import { sendEmail, buildAppointmentScheduledEmail, buildAppointmentRejectedEmail } from "@/lib/email";
import { DEPT_FN } from "@/lib/department-functions";
import type { ResolvedAssignee } from "./assignee";
import { REJECT_REASON_LABELS, type REJECT_REASON_CODES } from "./appointment-state";
import { escapeHtml } from "@/lib/html";
import { paths } from "@/lib/paths";

type RejectReasonCode = (typeof REJECT_REASON_CODES)[number];

/** Domaine de notification unique du module (spec 053) — même clé que déclarée dans le manifeste. */
const DOMAIN = "care";

/**
 * Notifications du nouveau flux (spec 052, lot 2) — affectation, dessaisissement, retour au
 * référent, date fixée par un membre du MSDP, rejet avec motif. Les emails aux accompagnants
 * ne contiennent jamais `message` ni `subject` : seulement l'identité et un lien.
 *
 * Spec 053 : un destinataire **avec un compte** (`userId` présent) reçoit toujours l'in-app ;
 * l'email qui l'accompagne suit désormais sa préférence du domaine "care", via le helper
 * partagé (`createNotification`/`notifyUsers`, option `email`). Un destinataire **sans compte**
 * (profil pastoral non rattaché, ou demandeur du formulaire public) reste sur un envoi direct,
 * inchangé : il n'a pas de préférence à régler.
 */

export type CareItemKind = "requests" | "followups";

function itemLink(kind: CareItemKind, id: string): string {
  return kind === "requests" ? paths.care.requestDetail(id) : paths.care.followup(id);
}

/** Rattachement de la notification à son objet, pour l'effacer avec lui (spec 057, ADR-0019). */
export function itemEntity(kind: CareItemKind, id: string): { entityType: string; entityId: string } {
  return { entityType: kind === "requests" ? "AppointmentRequest" : "MsdpFollowUp", entityId: id };
}

/** « la demande de rendez-vous pastoral de » / « le suivi de », suivi du nom de la personne. */
function itemLabel(kind: CareItemKind): string {
  return kind === "requests" ? "la demande de rendez-vous pastoral de" : "le suivi de";
}

/**
 * Affectation à un accompagnant : notification in-app s'il a un compte, et email s'il a une
 * adresse (spec 052 — les deux canaux ; l'absence d'email ne bloque pas l'affectation).
 */
export async function notifyAssigneeAssigned(params: {
  assignee: ResolvedAssignee;
  kind: CareItemKind;
  itemId: string;
  personName: string;
}): Promise<void> {
  const { assignee, kind, itemId, personName } = params;
  const link = itemLink(kind, itemId);
  const label = kind === "requests" ? "rendez-vous pastoral" : "suivi de nouveau converti";

  if (assignee.userId) {
    const appUrl = process.env.APP_URL ?? process.env.AUTH_URL ?? process.env.NEXTAUTH_URL ?? "";
    const email: NotificationEmailContent | undefined = assignee.email
      ? {
          subject: `Un ${label} vous a été confié`,
          html: `<p>Bonjour ${escapeHtml(assignee.name ?? "")},</p><p>Un ${label} concernant <strong>${escapeHtml(personName)}</strong> vous a été confié.</p><p><a href="${appUrl}${link}">Voir →</a></p>`,
        }
      : undefined;
    await createNotification(
      {
        userId: assignee.userId,
        domain: DOMAIN,
        type: "CARE_ASSIGNED",
        title: "Nouvel accompagnement confié",
        message: `On vous a confié ${itemLabel(kind)} ${personName}.`,
        link,
        ...itemEntity(kind, itemId),
      },
      email ? { email } : undefined
    ).catch(() => {});
    return;
  }

  // Profil pastoral sans compte : seul canal possible, aucune préférence à consulter.
  if (assignee.email) {
    const appUrl = process.env.APP_URL ?? process.env.AUTH_URL ?? process.env.NEXTAUTH_URL ?? "";
    await sendEmail({
      to: assignee.email,
      subject: `Un ${label} vous a été confié`,
      html: `<p>Bonjour ${escapeHtml(assignee.name ?? "")},</p><p>Un ${label} concernant <strong>${escapeHtml(personName)}</strong> vous a été confié.</p><p><a href="${appUrl}${link}">Voir →</a></p>`,
    }).catch(() => {});
  }
}

/** Dessaisissement : notifie l'ancien accompagnant s'il a un compte (email seul non prévu ici — le dessaisissement n'appelle pas à agir). */
export async function notifyAssigneeUnassigned(params: {
  userId: string | null;
  kind: CareItemKind;
  itemId: string;
  personName: string;
}): Promise<void> {
  if (!params.userId) return;
  await createNotification({
    userId: params.userId,
    domain: DOMAIN,
    type: "CARE_UNASSIGNED",
    title: "Accompagnement réaffecté",
    message: `Vous n'êtes plus en charge de ${itemLabel(params.kind)} ${params.personName}.`,
    link: paths.care(),
    ...itemEntity(params.kind, params.itemId),
  }).catch(() => {});
}

/** Retour au référent (handback) : tous les détenteurs de `care:qualify` de l'église. */
export async function notifyReferentsHandback(params: {
  churchId: string;
  kind: CareItemKind;
  itemId: string;
  personName: string;
  reason: string;
}): Promise<void> {
  const { churchId, kind, itemId, personName } = params;
  const referents = await prisma.userChurchRole.findMany({
    where: {
      churchId,
      OR: [{ role: { in: ["SUPER_ADMIN", "ADMIN", "PASTORAL_CARE_REFERENT"] } }],
    },
    select: { userId: true },
  });
  const userIds = Array.from(new Set(referents.map((r) => r.userId)));
  if (userIds.length === 0) return;
  await notifyUsers(userIds, {
    domain: DOMAIN,
    type: "CARE_HANDBACK",
    title: "Demande rendue pour réaffectation",
    // Motif en texte libre : lisible dans la demande, pas sur un écran verrouillé (spec 068).
    message: `La demande de ${personName} a été rendue ; le motif figure dans la demande.`,
    link: itemLink(kind, itemId),
    ...itemEntity(kind, itemId),
  });
}

/** Confié à un profil pastoral (validate/reassign) : le Protocole doit le planifier. */
export async function notifyProtocoleToSchedule(params: {
  churchId: string;
  requestId: string;
  personName: string;
}): Promise<void> {
  await notifyDeptMembers(params.churchId, DEPT_FN.PROTOCOLE, {
    domain: DOMAIN,
    type: "CARE_APPOINTMENT_VALIDATED",
    title: "Demande RDV à planifier",
    message: `La demande de ${params.personName} est prête à être planifiée.`,
    link: paths.agenda.schedule(),
    ...itemEntity("requests", params.requestId),
  }).catch(() => {});
}

/** Date fixée par un membre du MSDP (set_date) : le demandeur est prévenu, comme pour une planification par le protocole. */
export async function notifyRequesterScheduled(params: {
  requestId: string;
  userId: string | null;
  email: string | null;
  firstName: string;
  lastName: string;
  subject: string;
  churchId: string;
  scheduledFor: Date;
}): Promise<void> {
  const { userId, email, firstName, lastName, subject, churchId, scheduledFor } = params;
  const dateStr = scheduledFor.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const timeStr = scheduledFor.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

  if (userId) {
    let emailContent: NotificationEmailContent | undefined;
    if (email) {
      const church = await prisma.church.findUnique({ where: { id: churchId }, select: { name: true } });
      if (church) {
        const { subject: emailSubject, html } = buildAppointmentScheduledEmail({
          firstName,
          lastName,
          subject,
          churchName: church.name,
          startsAt: scheduledFor,
          location: null,
        });
        emailContent = { subject: emailSubject, html };
      }
    }
    await createNotification(
      {
        userId,
        domain: DOMAIN,
        type: "CARE_APPOINTMENT_SCHEDULED",
        title: "Rendez-vous pastoral confirmé",
        message: `Votre demande « ${subject} » a été planifiée le ${dateStr} à ${timeStr}.`,
        link: paths.requests(),
        ...itemEntity("requests", params.requestId),
      },
      emailContent ? { email: emailContent } : undefined
    ).catch(() => {});
    return;
  }

  // Demandeur sans compte (formulaire public) : seul canal possible, aucune préférence à consulter.
  if (email) {
    const church = await prisma.church.findUnique({ where: { id: churchId }, select: { name: true } });
    if (church) {
      const { subject: emailSubject, html } = buildAppointmentScheduledEmail({
        firstName,
        lastName,
        subject,
        churchName: church.name,
        startsAt: scheduledFor,
        location: null,
      });
      sendEmail({ to: email, subject: emailSubject, html }).catch(() => {});
    }
  }
}

/** Rejet, avec le motif qualifié en clair (T42). */
export async function notifyRequesterRejected(params: {
  requestId: string;
  userId: string | null;
  email: string | null;
  firstName: string;
  lastName: string;
  subject: string;
  churchId: string;
  reasonCode: RejectReasonCode;
  comment: string | null;
}): Promise<void> {
  const { userId, email, firstName, lastName, subject, churchId, reasonCode, comment } = params;
  const reasonLabel = REJECT_REASON_LABELS[reasonCode];
  const fullReason = comment ? `${reasonLabel} — ${comment}` : reasonLabel;

  if (userId) {
    let emailContent: NotificationEmailContent | undefined;
    if (email) {
      const church = await prisma.church.findUnique({ where: { id: churchId }, select: { name: true } });
      if (church) {
        const { subject: emailSubject, html } = buildAppointmentRejectedEmail({
          firstName,
          lastName,
          subject,
          churchName: church.name,
          rejectReason: fullReason,
        });
        emailContent = { subject: emailSubject, html };
      }
    }
    await createNotification(
      {
        userId,
        domain: DOMAIN,
        type: "CARE_APPOINTMENT_REJECTED",
        title: "Demande de RDV non retenue",
        message: `Votre demande de rendez-vous pastoral n'a pas pu être retenue. Motif : ${fullReason}`,
        link: paths.requests(),
        ...itemEntity("requests", params.requestId),
      },
      emailContent ? { email: emailContent } : undefined
    ).catch(() => {});
    return;
  }

  // Demandeur sans compte (formulaire public) : seul canal possible, aucune préférence à consulter.
  if (email) {
    const church = await prisma.church.findUnique({ where: { id: churchId }, select: { name: true } });
    if (church) {
      const { subject: emailSubject, html } = buildAppointmentRejectedEmail({
        firstName,
        lastName,
        subject,
        churchName: church.name,
        rejectReason: fullReason,
      });
      sendEmail({ to: email, subject: emailSubject, html }).catch(() => {});
    }
  }
}
