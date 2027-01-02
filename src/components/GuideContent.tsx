"use client";

import { Ban, CirclePlay, Eye, Pencil, X } from "lucide-react";
import Button from "@/components/ui/Button";
import IconButton from "@/components/ui/IconButton";
import StatusChip from "@/components/ui/StatusChip";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ROLE_LABELS, ROLE_DESCRIPTIONS, ALL_ROLES } from "@/lib/roles";
import type { Role } from "@/generated/prisma/client";
import { paths } from "@/lib/paths";

type RoleKey = Role;

interface GuideContentProps {
  readonly defaultRole: RoleKey;
}

type AccessLevel = "edit" | "read" | "none";

const GUIDE_ASSETS_BASE =
  "https://github.com/iccbretagne/koinonia/releases/download/guide-assets";

interface Feature {
  name: string;
  description: string;
  category: string;
  screenshotTitle: string;
  screenshotFile: string;
  access: Record<RoleKey, AccessLevel>;
}

const FEATURES: Feature[] = [
  // ── Planning ─────────────────────────────────────────────────────────────
  {
    name: "Accueil « Aujourd'hui »",
    description: "La page d'accueil rassemble vos prochains services, les événements à venir, les demandes en attente et des raccourcis adaptés à votre rôle et à vos équipes (au plus six, sans répéter la barre du bas). La recherche (⌘K ou Ctrl K) retrouve une page, un STAR ou un événement.",
    category: "Planning",
    screenshotTitle: "Page d'accueil",
    screenshotFile: "guide-today.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "edit", REPORTER: "edit", STAR: "edit", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "edit" },
  },
  {
    name: "Mon planning",
    description: "Depuis « Mon planning », retrouvez vos services à venir dans tous vos départements, les événements d'équipe (répétitions, réunions) et l'agenda de l'église. Nécessite un compte lié à votre fiche STAR.",
    category: "Planning",
    screenshotTitle: "Mon planning",
    screenshotFile: "guide-my-planning.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "edit", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Voir le planning",
    description: "Grille de planning par département avec les STAR et leurs statuts de service (En service, Indisponible, Remplaçant…) pour chaque événement. Filtrable par département ou ministère.",
    category: "Planning",
    screenshotTitle: "Vue planning",
    screenshotFile: "guide-planning-view.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "read", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Modifier le planning",
    description: "Changez les statuts de service des STAR directement depuis la grille. Les modifications sont sauvegardées automatiquement (auto-save).",
    category: "Planning",
    screenshotTitle: "Édition du planning",
    screenshotFile: "guide-planning-edit.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Statistiques du planning",
    description: "Visualisez les taux de présence et de disponibilité par département sur une période donnée. Export Excel disponible.",
    category: "Planning",
    screenshotTitle: "Statistiques du planning",
    screenshotFile: "guide-planning-stats.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "read", MINISTER: "read", DEPARTMENT_HEAD: "read", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },

  // ── Événements ───────────────────────────────────────────────────────────
  {
    name: "Voir les événements",
    description: "Liste et calendrier mensuel des événements planifiés. Filtrez par type (Culte, Concert, Réunion…).",
    category: "Événements",
    screenshotTitle: "Liste et calendrier des événements",
    screenshotFile: "guide-events-list.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "read", DEPARTMENT_HEAD: "read", DISCIPLE_MAKER: "none", REPORTER: "read", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Gérer les événements",
    description: "Créez, modifiez ou supprimez des événements. Activez le suivi de présence pour le discipolat sur les événements concernés.",
    category: "Événements",
    screenshotTitle: "Gestion des événements",
    screenshotFile: "guide-events-manage.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Événements d'équipe",
    description: "Planifiez les rendez-vous internes d'un département (répétition, réunion, formation) depuis le planning du département. Les membres du département les voient en lecture seule dans « Mon planning ».",
    category: "Événements",
    screenshotTitle: "Événements d'équipe",
    screenshotFile: "guide-team-events.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "read", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Service d'accueil",
    description: "Depuis « Service d'accueil », tenez le pool des familles qui assurent l'accueil (ajout, désactivation) et affectez une famille à chaque événement avec service d'accueil, en rotation selon leur dernier service.",
    category: "Événements",
    screenshotTitle: "Service d'accueil",
    screenshotFile: "guide-welcome-duty.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Trame des annonces",
    description: "Déposez la feuille d'annonces d'un culte (PDF ou Word) depuis « Trame des annonces » ; chaque dépôt remplace le précédent. Dépôt réservé à l'administration et au Secrétariat ; lecture ouverte aux Ministres, aux responsables de département et à l'équipe Modération.",
    category: "Événements",
    screenshotTitle: "Trame des annonces",
    screenshotFile: "guide-announcement-sheet.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "read", DEPARTMENT_HEAD: "read", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Comptes rendus",
    description: "Saisissez les comptes rendus d'événements : orateur, titre du message, statistiques de présence par département. Export Excel des statistiques sur une période choisie.",
    category: "Événements",
    screenshotTitle: "Comptes rendus d'événements",
    screenshotFile: "guide-reports.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "edit", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },

  // ── Membres ──────────────────────────────────────────────────────────────
  {
    name: "Voir les membres (STAR)",
    description: "Liste des STAR avec leurs départements, ministères et informations de contact. Filtrée automatiquement selon le périmètre du rôle (ministère ou département assigné).",
    category: "Membres",
    screenshotTitle: "Liste des STAR",
    screenshotFile: "guide-members-list.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "read", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Gérer les membres (STAR)",
    description: "Ajoutez, modifiez ou supprimez des STAR. Gérez leurs affectations à des départements (principal ou secondaire), repérez et fusionnez les doublons. Un responsable de département ne fusionne que deux fiches entièrement dans son périmètre.",
    category: "Membres",
    screenshotTitle: "Gestion des STAR",
    screenshotFile: "guide-members-manage.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },

  // ── Discipolat ───────────────────────────────────────────────────────────
  {
    name: "Relations de discipolat",
    description: "Gérez les liens FD ↔ disciple. Ajoutez un disciple (STAR existant ou nouveau membre), modifiez le FD ou le premier FD. Filtre \"Mes disciples\" disponible pour les admin/secrétaires liés à une fiche STAR.",
    category: "Discipolat",
    screenshotTitle: "Relations de discipolat",
    screenshotFile: "guide-discipleship-relations.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "read", DEPARTMENT_HEAD: "read", DISCIPLE_MAKER: "edit", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Appel de présence",
    description: "Enregistrez la présence de vos disciples pour chaque événement de discipolat. Les Faiseurs de Disciples ne peuvent marquer que leurs propres disciples.",
    category: "Discipolat",
    screenshotTitle: "Appel de présence discipolat",
    screenshotFile: "guide-discipleship-appel.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "edit", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Statistiques & Export",
    description: "Visualisez les taux de présence par disciple sur une période. Export Excel de l'ensemble des relations et statistiques de l'église (réservé à Super Admin, Admin et Secrétaire).",
    category: "Discipolat",
    screenshotTitle: "Statistiques discipolat",
    screenshotFile: "guide-discipleship-stats.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "read", DEPARTMENT_HEAD: "read", DISCIPLE_MAKER: "read", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },

  // ── Annonces ─────────────────────────────────────────────────────────────
  {
    name: "Nouvelle demande",
    description: "Déposez une demande : diffusion d'annonce (interne, réseaux sociaux, visuel) depuis /demandes/nouvelle. Renseignez le titre, le brief, la deadline et les canaux souhaités.",
    category: "Demandes",
    screenshotTitle: "Nouvelle demande",
    screenshotFile: "guide-requests-new.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Mes demandes",
    description: "Suivez l'état de toutes vos soumissions depuis /demandes : En attente, En cours, Livrée, Refusée. L'annonce principale affiche le statut du visuel associé si demandé.",
    category: "Demandes",
    screenshotTitle: "Mes demandes",
    screenshotFile: "guide-requests-list.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Traitement des demandes (Secrétariat)",
    description: "Traitez les annonces et les demandes (événements, planning, accès) depuis /demandes/traitement : trois onglets À traiter, En cours, Traitées, une file triée par échéance (En retard, Cette semaine, Plus tard), recherche et filtres par type. Ouvrez une demande pour voir le détail et agir : approuver, refuser avec motif, marquer une annonce diffusée. Un refus ou une annulation demande un motif, transmis au demandeur ; « Annuler » dans le message de confirmation revient sur une mise en cours ou une diffusion. Visible pour les membres du département Secrétariat.",
    category: "Demandes",
    screenshotTitle: "Traitement des demandes — Secrétariat",
    screenshotFile: "guide-secretariat-dashboard.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Demandes visuels (Prod. Média)",
    description: "Traitez les demandes de création de visuels depuis l'onglet « Demandes » de l'espace Visuels (menu « Communication & Production »), sur le même modèle que le Secrétariat : file par échéance, onglets À traiter, En cours, Traitées. Prenez en charge en rattachant un projet média existant ou nouveau, puis marquez le visuel livré, avec un lien de livraison si besoin. Une annulation demande un motif. Visible pour les membres du département Production Média.",
    category: "Demandes",
    screenshotTitle: "Dashboard Production Média",
    screenshotFile: "guide-media-dashboard.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Demandes réseaux sociaux (Communication)",
    description: "Traitez les demandes de publication réseaux sociaux depuis la carte « Réseaux sociaux » du menu « Communication & Production », sur le même modèle que le Secrétariat : file par échéance, onglets À traiter, En cours, Traitées. Prenez en charge, puis marquez publiée avec le lien du post si vous l'avez ; une annulation demande un motif, transmis au demandeur. Visible pour les membres du département Communication.",
    category: "Demandes",
    screenshotTitle: "Dashboard Communication",
    screenshotFile: "guide-communication-dashboard.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },

  // ── Absences ─────────────────────────────────────────────────────────────
  {
    name: "Connecter mon assistant IA (MCP)",
    description: "Depuis « Mon profil › Assistants IA connectés », copiez l'adresse du serveur et ajoutez-la comme connecteur dans votre assistant IA (Claude, ChatGPT, Claude Code). Il vous renvoie vers Koinonia : choisissez l'église et autorisez. L'assistant lit uniquement ce que vous voyez déjà (planning, événements, demandes, comptes rendus, audio, guide), et jamais le suivi pastoral, les coordonnées bancaires ni les coordonnées d'autrui. Si vous cochez la case des actions à l'autorisation, il peut aussi agir pour vous selon vos droits — déclarer une absence, répondre à une demande de disponibilité, et pour un responsable remplir ou recopier un planning, attribuer les tâches, relancer les sans-réponse, publier des consignes, saisir pour un STAR de son périmètre, remplir un compte rendu, créer des événements, réserver une salle, proposer des créneaux d'entretien pour l'équipe Vie des STAR ou, selon votre rôle sur un événement de billetterie, le conduire (création, paramétrage, équipe, paiements, réservations, restauration), ou encore préparer et publier le portail d'accueil et le guide du conseiller si vous en avez le droit — toujours en deux temps : il vous montre un résumé et n'enregistre qu'après votre accord dans la conversation. Il peut aussi préparer une demande (annonce, visuel, événement) sous forme de lien vers le formulaire prérempli, que vous envoyez vous-même. Vous révoquez l'accès d'un clic ; une connexion inutilisée 90 jours expire. L'administrateur de l'église active la fonction dans les paramètres de l'église, où il voit aussi la liste des comptes connectés.",
    category: "Profil",
    screenshotTitle: "Assistants connectés",
    screenshotFile: "guide-assistants.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "edit", REPORTER: "edit", STAR: "edit", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "edit" },
  },
  {
    name: "Photos et visuels (Communication & Production)",
    description: "L'espace « Communication & Production » regroupe les photos d'événements, les projets de visuels et leurs demandes, et les demandes réseaux sociaux, selon votre équipe. « Partager une sélection » crée un lien de partage ; le bouton « Partages » liste les liens actifs et permet de les révoquer. La carte « Galerie » rassemble toutes les photos et tous les visuels validés, par mois, avec des filtres (type, période, événement ou projet, recherche), une visionneuse et le téléchargement d'une sélection ; l'Admin ou le Ministre des équipes média peut y donner accès à une personne précise (« Accès »), en lecture et téléchargement, avec une date de fin facultative. Pour importer d'un coup les photos retouchées d'un dossier, demandez à votre assistant IA connecté (« Mon profil › Assistants connectés », action d'écriture cochée) : il crée l'événement si besoin et ouvre un ticket d'import ; téléchargez le script Windows, lancez-le d'abord en simulation puis avec -Appliquer. Les photos (JPEG, PNG, WebP, 50 Mo au plus) sont validées d'office à votre nom et apparaissent dans « Imports par l'assistant » sur la page de l'événement ; le ticket vaut 6 heures et se révoque à tout moment. Le chemin inverse existe : demandez à l'assistant d'exporter les photos validées d'un événement ; il ouvre un ticket d'export, et le script d'export les télécharge dans le dossier de votre choix (-Destination), sous leur nom d'origine, sans jamais écraser un fichier.",
    category: "Demandes",
    screenshotTitle: "Communication & Production",
    screenshotFile: "guide-media.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Indiquer mes disponibilités",
    description: "Depuis « Disponibilités », répondez pour chaque événement du mois : Disponible, Si besoin ou Pas disponible. Chaque mois, la collecte s'ouvre pour tous les STAR avec une date limite visible ; sans réponse après cette date, vous êtes considéré comme indisponible. Si vous servez dans plusieurs départements, « Préciser par département » permet de répondre différemment. Pour une absence de plusieurs jours, utilisez « Pas disponible du … au … », avec un remplaçant facultatif ; si vous êtes déjà planifié sur des services de la période, l'écran vous les liste avant d'enregistrer, et vous en serez retiré pour que vos responsables vous remplacent. Vos périodes à venir s'affichent sous « Mes périodes d'indisponibilité », où vous pouvez les modifier ou les annuler. Un responsable peut répondre à votre place (« Répondre pour… ») : la réponse porte alors la mention « Saisi par ».",
    category: "Absences",
    screenshotTitle: "Mes disponibilités",
    screenshotFile: "guide-disponibilites.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "edit", REPORTER: "edit", STAR: "edit", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "edit" },
  },
  {
    name: "Lire les disponibilités dans la grille",
    description: "Dans la grille du planning, chaque STAR affiche sa disponibilité (disponible, si besoin, sans réponse, indisponible, « en retard »), les STAR disponibles sont classés en premier et un compteur résume la situation. Placer un STAR indisponible reste possible mais affiche un avertissement avec la raison. « Interroger l'équipe sur leurs disponibilités » et « Relancer les sans-réponse » (une fois par jour) permettent de demander ou de relancer la réponse sans attendre la collecte.",
    category: "Absences",
    screenshotTitle: "Disponibilités dans la grille",
    screenshotFile: "guide-disponibilites-grille.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "read", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Je ne peux plus servir",
    description: "Depuis « Mon planning », « Je ne peux plus » vous retire d'un service avant la date limite de planification, avec un message facultatif : votre responsable est prévenu tout de suite et choisit un remplaçant. Vous déclarer « Pas disponible » sur un service où vous êtes planifié, ou déclarer une période qui le couvre, a le même effet, après confirmation. Annuler ou raccourcir la période vous rend les services qui n'ont pas encore été pourvus. Tant que personne n'a été choisi, « Annuler mon désistement » vous rend votre place. Passé la date limite, contactez directement votre responsable : ses coordonnées s'affichent sur le service.",
    category: "Absences",
    screenshotTitle: "Je ne peux plus",
    screenshotFile: "guide-je-ne-peux-plus.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "edit", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Remplacer un STAR désisté",
    description: "Quand un STAR se désiste, vous recevez une notification qui ouvre l'écran du service à remplacer : son message et les remplaçants possibles (disponibles d'abord, puis « si besoin », tous libres ce jour-là). « Choisir » le place avec le même statut et le STAR désisté est prévenu ; « Ne pas remplacer » clôt le désistement. Vous pouvez aussi placer quelqu'un depuis la grille, où le service apparaît « À remplacer », même après la date limite, jusqu'au début de l'événement. Sans réponse, une relance arrive 48 h avant.",
    category: "Absences",
    screenshotTitle: "Service à remplacer",
    screenshotFile: "guide-remplacement.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "read", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Régler la collecte",
    description: "L'onglet « Collectes » (menu « Disponibilités ») liste le mois en cours et les suivants avec l'état de leur collecte ; « Ouvrir maintenant » ouvre celle d'un mois à l'avance et notifie aussitôt les STAR. Le lien « Réglages » permet d'activer ou non la collecte automatique et de choisir combien de mois avant l'ouverture, combien de jours avant le début du mois pour la clôture et pour la relance des sans-réponse.",
    category: "Absences",
    screenshotTitle: "Paramètres de la collecte",
    screenshotFile: "guide-disponibilites-parametres.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Indisponibilités de mon périmètre",
    description: "L'onglet « Indisponibilités de l'équipe » (menu « Disponibilités ») liste les périodes d'absence et les réponses « Pas disponible » à venir de votre périmètre, en tableau ou en frise, avec filtres par période, département et statut. Déclarer une période pour un STAR planifié le retire, après avertissement, des services couverts avant leur date limite : vous recevez pour chacun les remplaçants possibles. Une période à venir peut être modifiée (dates, départements, motif, remplaçants) ou annulée ; les services encore à remplacer qu'elle ne couvre plus sont rendus au STAR, et les conflits de planning sont réévalués. Export Excel respectant les filtres actifs.",
    category: "Absences",
    screenshotTitle: "Indisponibilités",
    screenshotFile: "guide-absences-vue-ensemble.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },

  // ── Tâches ───────────────────────────────────────────────────────────────
  {
    name: "Tâches de département",
    description: "Depuis le planning (/planning/departements), la vue « Tâches » permet de définir les tâches récurrentes d'un département (Mixage, Retours, Accueil VIP…) et d'affecter un STAR à chacune pour un événement donné. Complète le planning : celui-ci dit qui est en service, les tâches disent qui fait quoi.",
    category: "Tâches",
    screenshotTitle: "Tâches du département",
    screenshotFile: "guide-taches.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "read", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },

  // ── Administration ────────────────────────────────────────────────────────
  {
    name: "Accès & rôles",
    description: "Attribuez les rôles (Ministre, Resp. Département, Secrétaire, FD, Reporter…). Validez ou rejetez les demandes d'onboarding, et liez ou déliez un compte à une fiche STAR. Un Ministre n'attribue que les rôles rattachables (Ministre, Resp. département, STAR) dans son ministère ; nommer un Admin, un Secrétaire, un Comptable ou un Référent soins pastoraux est réservé à l'Admin et au Super Admin. Un responsable de département peut être désigné adjoint.",
    category: "Administration",
    screenshotTitle: "Accès & rôles",
    screenshotFile: "guide-access-roles.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Ministères & départements",
    description: "Créez et organisez les ministères et leurs départements (le Ministre, dans son ministère). Configurez les fonctions de département (Secrétariat, Communication, Production Média, Photos, Captation audio, Intégration, MSDP…) — une fonction peut être partagée par plusieurs départements ; celles qui ouvrent des dossiers de personnes ou de l'argent (Secrétariat, Intégration, MSDP, Vie des STAR, Formation, Navette, Librairie) sont réglées par un Admin. Les ministères et départements « système » restent réservés au Super Admin.",
    category: "Administration",
    screenshotTitle: "Gestion des ministères et départements",
    screenshotFile: "guide-admin-departments.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "edit", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Paramètres de l'église",
    description: "Depuis « Paramètres de l'église », l'Admin règle les emails du secrétariat et de la comptabilité, la couleur et le logo de l'église (affiché à la place des plumes ICC, avec une version facultative pour le thème sombre) et le responsable pastoral, et gère les profils pastoraux. Créer ou supprimer une église, en changer le nom, l'adresse publique ou le superviseur reste réservé au Super Admin.",
    category: "Administration",
    screenshotTitle: "Paramètres de l'église",
    screenshotFile: "guide-admin-church.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Icône de l'application",
    description: "Le Super Admin dépose l'icône de Koinonia pour toute l'instance (écran d'accueil, onglet du navigateur, notifications) : image carrée PNG, JPEG ou WebP de 512 px au moins, avec un aperçu iPhone, Android, onglet et notification avant d'enregistrer. Une silhouette blanche pour les notifications Android se dépose en plus, sinon une cloche s'affiche. « Revenir à l'icône par défaut » rétablit l'icône livrée. Sur iPhone, une application déjà installée garde l'ancienne icône jusqu'à sa réinstallation.",
    category: "Administration",
    screenshotTitle: "Icône de l'application",
    screenshotFile: "guide-admin-app-icon.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "none", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Messages système",
    description: "Publiez un message dans un bandeau en haut de Koinonia pour toute l'église, certains rôles ou certains ministères et départements (membres et responsables, ou responsables seulement) : maintenance, nouveautés, consigne. Choisissez la sévérité (Information, Important, Urgent) et la période ; le message est notifié au début de la période selon les préférences de chacun — un message Urgent part par email même si la personne a coupé ces messages, et son bandeau ne se ferme pas. Suivez le nombre de personnes visées, de vues et de fermetures. Le Super Admin peut s'adresser à toute l'instance.",
    category: "Administration",
    screenshotTitle: "Messages système",
    screenshotFile: "guide-admin-messages.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Gestion des utilisateurs",
    description: "Consultez tous les comptes de l'église, pré-créez-en un avant sa première connexion, ou supprimez un compte préparé par erreur qui ne s'est jamais connecté (spec 054).",
    category: "Administration",
    screenshotTitle: "Gestion des utilisateurs",
    screenshotFile: "guide-admin-users.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Journaux d'audit",
    description: "Historique complet et horodaté de toutes les modifications : qui a créé, modifié ou supprimé quoi. Filtrable par type d'entité et période.",
    category: "Administration",
    screenshotTitle: "Journaux d'audit",
    screenshotFile: "guide-admin-audit-logs.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },

  // ── Profil ────────────────────────────────────────────────────────────────
  {
    name: "Profil & liaison STAR",
    description: "Complétez votre profil et liez votre compte à votre fiche STAR : la liaison débloque « Mon planning », les disponibilités et le filtre « Mes disciples ». Choisissez aussi le thème (Clair, Sombre, Système) et, dans « Notifications », les emails que vous souhaitez recevoir, domaine par domaine.",
    category: "Profil",
    screenshotTitle: "Profil et liaison STAR",
    screenshotFile: "guide-profile.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "edit", REPORTER: "edit", STAR: "edit", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "edit" },
  },

  // ── Salles ───────────────────────────────────────────────────────────────
  {
    name: "Réserver une salle",
    description: "Depuis /ressources/salles, la vue « Semaine » affiche toutes les salles d'un coup, en grille salles × jours, pour repérer immédiatement celles qui sont libres ; le calendrier mensuel est lui aussi multi-salles et le choix d'une salle devient un filtre facultatif. Un encart « Mes réservations », visible quelle que soit la vue, liste vos prochaines réservations avec les actions de main courante au plus près. Réservez un créneau depuis cette même page. La réservation est soumise à l'accord de l'équipe de contrôle si la salle le requiert.",
    category: "Salles",
    screenshotTitle: "Réservation de salles",
    screenshotFile: "guide-salles-reservation.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Contrôle des mains courantes",
    description: "Validez l'état des lieux (ouverture/fermeture) des salles réservées depuis /ressources/salles/checklists. Accessible aux gestionnaires de salles et, par appartenance de département, aux membres de l'équipe de contrôle — indépendamment du rôle global.",
    category: "Salles",
    screenshotTitle: "Contrôle des mains courantes",
    screenshotFile: "guide-salles-mains-courantes.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },

  // ── Librairie ────────────────────────────────────────────────────────────
  {
    name: "Librairie",
    description: "La librairie de l'église (Ressources › Librairie) rejoint Koinonia par étapes et remplacera eLib : caisse, catalogue, stock, ventes, réservations, commandes des autres églises, trésorerie et statistiques. L'accueil ne montre que les écrans auxquels vous avez droit. Les Admins gèrent tout ; la Secrétaire consulte et commande ; le Comptable consulte et tient la trésorerie de la librairie. L'équipe est le département de fonction « Librairie » : ses membres (STAR compris) vendent, consultent et commandent, ses responsables et adjoints gèrent la librairie et tiennent sa trésorerie. Le Ministre du ministère n'y gagne rien d'office. Sur l'Accueil, une carte « Librairie » montre l'état de la caisse et ce qui attend une action (réservations, commandes, ajustements, journées à valider), et la recherche (⌘K ou Ctrl K) mène directement à la Caisse, au Scanner ou au Catalogue. Pour passer d'un écran à l'autre, utilisez les onglets en haut de chaque écran ; « ‹ Librairie » (sur ordinateur) ou la flèche de la barre du haut (sur téléphone) ramène à l'accueil, qui propose aussi « Voir la vitrine » aux responsables. Pendant la reprise depuis eLib, un bandeau l'indique : tout se consulte, mais rien ne se saisit jusqu'à la bascule.",
    category: "Librairie",
    screenshotTitle: "Accueil de la librairie",
    screenshotFile: "guide-librairie.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "read", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "read" },
  },
  {
    name: "Catalogue de la librairie",
    description: "Les livres et packs de la librairie (Librairie › Catalogue). Les responsables ajoutent un livre en saisissant ou en scannant son ISBN puis « Chercher » : les boutiques des éditeurs déclarées dans les Paramètres, Google Books et Open Library proposent une fiche (titre, auteur, prix, couverture) qui préremplit le formulaire, rien n'est enregistré sans vous. Un pack regroupe plusieurs livres vendus ensemble. Les champs « Série » et « Tome » (un numéro, ou une édition comme « AT+NT ») font apparaître le tome dans une pastille à côté du titre, partout dans la librairie et sur la vitrine, et la recherche trouve « Tome 2 » ou le nom de la série. Un livre qui n'est plus vendu est retiré du catalogue, jamais supprimé. Deux vues, mémorisées sur l'appareil : « Tableau » (titre, code, thème, prix, stock, tri par colonne) et « Couvertures » (grille, pour repérer d'un coup d'œil les livres sans image). Filtrez par état (actifs, packs, retirés), thème et complétude : « À compléter » regroupe les fiches sans ISBN, sans couverture, sans auteur ni éditeur, sans résumé ou à 0 €, et la fiche du livre dit ce qui manque. Les autres lecteurs consultent les fiches.",
    category: "Librairie",
    screenshotTitle: "Catalogue de la librairie",
    screenshotFile: "guide-librairie-catalogue.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "read", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "read" },
  },
  {
    name: "Stock de la librairie",
    description: "Le stock se constate (Librairie › Stock) : réceptions, ajustements et ventes, par livre et par origine (fonds propre ou dépôt-vente, dont la part due est figée à la réception). Un réapprovisionnement se saisit en lot (onglet « Réceptions », « Nouveau lot ») : un nom, l'origine, la date, les livres reçus avec leur quantité, et la référence ou le lien de la pièce Metanoia ; le nom, la note et le lien se complètent ensuite par « Détail ». Les réceptions faites au scanner apparaissent « Sans lot ». Une réception ne se modifie plus : une erreur se corrige par un ajustement motivé (casse, perte, don, inventaire, correction). Les ajustements et l'inventaire de l'équipe attendent la relecture d'un responsable ; ceux d'un responsable s'appliquent d'office, sans jamais rendre le stock négatif. Le repère « Stock faible » suit le seuil de chaque livre.",
    category: "Librairie",
    screenshotTitle: "Stock de la librairie",
    screenshotFile: "guide-librairie-stock.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "read", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "read" },
  },

  {
    name: "Caisse de la librairie",
    description: "La caisse s'ouvre en plein écran (Librairie › Caisse). On ouvre d'abord la session du jour avec le fond de caisse ; chaque bénévole vend ensuite sous son propre compte (« Changer de vendeur » affiche un QR code : le bénévole suivant le lit avec son téléphone, déjà connecté à Koinonia, confirme, et la caisse s'ouvre à son nom sans repasser par Google ; le code vaut 2 minutes et ne sert qu'une fois ; en début de journée, un ordinateur enregistré comme poste de caisse par un responsable, dans Paramètres, affiche directement ce QR sur son lien de démarrage, l'adresse de Koinonia suivie de /caisse). Scannez un livre ou cherchez-le (F2), ajustez quantités et remises, puis encaissez (F9) en un ou plusieurs moyens de paiement ; la monnaie à rendre s'affiche. Le moment de service (« 1er Culte », « 2e Culte »…) est retenu sur l'appareil ; le genre (Femme, Homme), la tranche d'âge (moins de 18 ans, 18–35, 35–65, plus de 65 ans) et « STAR » de l'acheteur se notent d'un toucher en haut de l'encaissement : facultatifs et sans nom, ils font les statistiques. En fin de journée, comptez les espèces et clôturez : un écart demande un motif.",
    category: "Librairie",
    screenshotTitle: "Caisse de la librairie",
    screenshotFile: "guide-librairie-caisse.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Ventes de la librairie",
    description: "Les sessions de caisse et leurs ventes (Librairie › Ventes) : recette, totaux par moyen de paiement, espèces attendues et comptées. Les ventes enregistrées hors session (historique d'eLib) se lisent journée par journée. Chaque session ou journée montre le lien Metanoia du jour, que la trésorerie de la librairie peut noter (« Noter le lien »). Une vente ne se modifie pas : une erreur se corrige par « Faire un avoir », qui remet les livres en stock aux mêmes origines et rembourse par le moyen choisi. L'équipe fait un avoir dans la session ouverte ; un responsable aussi sur une vente plus ancienne, et valide la journée une fois la caisse clôturée.",
    category: "Librairie",
    screenshotTitle: "Ventes de la librairie",
    screenshotFile: "guide-librairie-ventes.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "read", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "read" },
  },

  {
    name: "Trésorerie de la librairie",
    description: "Librairie › Trésorerie : soldes de la caisse de la librairie en espèces et en Wero, somme due à chaque origine (la part figée à chaque vente, moins les reversements) avec « Reverser », remises (dépôt en banque, remise à l'église) et apports, et le lien Metanoia de chaque journée. Une remise « Remis sur » un compte de l'église ou un reversement « Payé depuis » un compte apparaît tout seul dans la trésorerie de l'église, sans double saisie ; un mois clôturé n'y accepte plus de changement.",
    category: "Librairie",
    screenshotTitle: "Trésorerie de la librairie",
    screenshotFile: "guide-librairie-tresorerie.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "edit" },
  },
  {
    name: "Statistiques de la librairie",
    description: "Librairie › Statistiques, sur la période choisie (raccourcis « Ce mois », « 12 derniers mois », « Depuis le début »). « Vue d'ensemble » : chiffre d'affaires, part reversée, marge de l'église, stock valorisé, panier moyen, évolution par origine avec tendance et prévision de la période suivante, publics (genre, âge, STAR), moyens de paiement, thèmes, maisons d'édition, moments de service, jours de la semaine, coups de cœur, pouls des réceptions et stock faible avec autonomie. Cliquer une valeur filtre tout le tableau de bord (pastilles « Tout effacer ») ; le filtre « Moment » et la granularité affinent l'évolution. « Data Studio » croise deux dimensions pour une mesure (ex. Moment × Âge), avec export CSV. « Tableaux » garde les tableaux détaillés, le stock dormant, l'« Export tableur » et le « Rapport A4 ».",
    category: "Librairie",
    screenshotTitle: "Statistiques de la librairie",
    screenshotFile: "guide-librairie-statistiques.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "read", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "read" },
  },

  {
    name: "Réservations de la librairie",
    description: "Librairie › Réservations : prendre une réservation au comptoir (nom, téléphone ou email, livres), voir celles arrivées par la vitrine, prévenir le client quand c'est prêt (email automatique s'il en a donné un, sinon l'appeler), puis « Remettre à la caisse » : la caisse s'ouvre avec le panier et la vente clôt la réservation. Une réservation ne bloque pas le stock ; « À commander » signale un livre manquant. Les coordonnées sont effacées 365 jours après la clôture. Les responsables activent aussi la vitrine publique (adresse /librairie/…) et son texte d'accueil.",
    category: "Librairie",
    screenshotTitle: "Réservations de la librairie",
    screenshotFile: "guide-librairie-reservations.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Vitrine de la librairie",
    description: "La vitrine publique (adresse /librairie/…, sans compte) présente la librairie comme une vraie boutique : recherche par titre, auteur ou ISBN, rayons, « Disponibles seulement », et deux vues mémorisées sur l'appareil, « Mosaïque » (couvertures) et « Liste ». Un livre ouvre sa fiche (résumé, auteur, éditeur, rayon, ISBN, prix, « Disponible » ou « Sur commande », jamais de quantité) avec « Ajouter à ma réservation ». Le client réserve avec son nom, son email ou son téléphone et son accord daté ; il paie au retrait, la vitrine n'encaisse rien. Sur téléphone, « Ma réservation » reste en bas de l'écran. Les responsables l'activent et rédigent son texte d'accueil dans Réservations, et l'ouvrent depuis « Voir la vitrine » ; coupée ou pendant la reprise, ils en voient un aperçu sans pouvoir réserver, et le public lit « page non disponible ».",
    category: "Librairie",
    screenshotTitle: "Vitrine de la librairie",
    screenshotFile: "guide-librairie-vitrine.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },

  {
    name: "Scanner de la librairie",
    description: "Librairie › Scanner, sur le téléphone : « Scanner avec l'appareil photo » lit le code-barres des livres : placez-le dans le cadre, à environ 20 cm ; le livre peut être tenu droit ou en travers. L'écran occupe tout le téléphone, « Quitter » en sort ; l'envoi du panier reste en bas. Un livre sans code-barres se cherche dans le même champ par son titre, sa série, son tome (« Tome 2 ») ou son auteur : touchez-le dans la liste, comme s'il était scanné. Mode Panier : chaque livre scanné s'ajoute ; « Envoyer à la caisse » le fait apparaître à la caisse (« Paniers du téléphone » › Prendre). Mode Stock : le stock du livre, par origine. Mode Réception : origine et quantité reçues, relues ensuite par un responsable.",
    category: "Librairie",
    screenshotTitle: "Scanner de la librairie",
    screenshotFile: "guide-librairie-scanner.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },

  {
    name: "Commandes entre églises",
    description: "Librairie › Commandes. Église invitée (Admin, Secrétaire, équipe Librairie) : onglet Commander, « Nouvelle commande » auprès d'une librairie qui vous partage son catalogue, un sachet par fidèle (nom complet, téléphone facultatif, livres) ; enregistrez le brouillon puis « Envoyer à la librairie ». La librairie ne reçoit que le prénom et l'initiale du nom. Vous êtes prévenu quand la commande est prête (avec ses indisponibilités) puis remise ; annulation possible tant qu'elle n'est pas prête. Librairie fournisseur (responsables) : onglet Reçues pour marquer reçue, préparer, déclarer des indisponibilités, marquer prête, remettre (une vente est enregistrée) puis réglée ; onglet Partages pour ouvrir ou retirer votre catalogue à une église et régler le seuil « stock faible ».",
    category: "Librairie",
    screenshotTitle: "Commandes entre églises",
    screenshotFile: "guide-librairie-commandes.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },

  // ── Suivi pastoral ───────────────────────────────────────────────────────
  {
    name: "Demande de RDV pastoral",
    description: "Déposez une demande de rendez-vous avec un pasteur ou responsable depuis « Demander un rendez-vous » dans « Mes demandes ». Ouvert à tout compte de l’église, quel que soit son rôle (au plus 5 demandes par heure). Suivez ensuite l'état de la demande (et, si elle est refusée, le motif) dans la section « Rendez-vous pastoraux » de « Mes demandes ».",
    category: "Suivi pastoral",
    screenshotTitle: "Demande de RDV pastoral",
    screenshotFile: "guide-care-demande.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "edit", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Qualification et affectation des demandes",
    description: "Depuis /pastoral/suivi, confiez chaque demande de RDV en attente à un profil pastoral ou à un STAR accompagnant (membres du MSDP par défaut, plus les STAR ajoutés nominativement — voir « Accompagnants » ci-dessous ; indicateur « prévenu par email seulement » si le profil pastoral n'a pas de compte), avec une note optionnelle — ou rejetez-la avec un motif qualifié (liste fixe + commentaire libre). Une demande déjà confiée peut être réaffectée à un autre référent.",
    category: "Suivi pastoral",
    screenshotTitle: "Qualification et affectation des demandes de RDV",
    screenshotFile: "guide-care-qualification.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "read", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "none" },
  },
  {
    name: "Suivi par le référent : date et compte rendu",
    description: "Sur la fiche d'une demande confiée (/pastoral/suivi/rendez-vous/[id]), le référent en charge peut fixer lui-même la date du rendez-vous s'il est membre du MSDP (un profil pastoral est planifié par le protocole, voir « Vue et planification agenda » ci-dessous), rendre la demande avec une raison s'il ne peut pas la suivre (elle revient aux Référents soins pastoraux pour être confiée à nouveau), puis renseigner le compte rendu du rendez-vous une fois celui-ci passé : tenu, orienté vers un suivi de nouveau converti, absent (clôturer ou replanifier), ou nouveau rendez-vous à reprendre.",
    category: "Suivi pastoral",
    screenshotTitle: "Suivi par le référent",
    screenshotFile: "guide-care-suivi-accompagnant.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "read", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "none" },
  },
  {
    name: "Suivi des nouveaux convertis (MSDP)",
    description: "Depuis l'onglet « Nouveaux convertis » de /pastoral/suivi, créé automatiquement à la réponse à l'appel au salut : confiez le suivi à un profil pastoral ou à un membre du MSDP, puis, en tant que référent en charge, faites progresser le statut (contacté, en formation, terminé), ajoutez des notes, ou rendez le suivi au référent. Un Référent soins pastoraux peut aussi réaffecter ou rouvrir un suivi abandonné.",
    category: "Suivi pastoral",
    screenshotTitle: "Suivi des nouveaux convertis",
    screenshotFile: "guide-care-msdp.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "read", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "none" },
  },
  {
    name: "Vue et planification agenda",
    description: "Consultez l'agenda hebdomadaire de chaque profil pastoral depuis /pastoral/agenda, planifiez les créneaux des demandes confiées à un profil pastoral depuis /pastoral/planification (un membre du MSDP fixe lui-même sa date depuis /pastoral/suivi), ou inscrivez directement une activité ou un rendez-vous avec le bouton \"Ajouter à l'agenda\" de /pastoral/agenda. Un titulaire de profil pastoral voit également \"Mon agenda\", indépendamment de son rôle global.",
    category: "Suivi pastoral",
    screenshotTitle: "Vue et planification de l'agenda",
    screenshotFile: "guide-agenda-planification.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Paramètres du suivi pastoral (délais de relance)",
    description: "Depuis /pastoral/suivi/parametres, réglez les deux délais au-delà desquels une demande est signalée à relancer dans le bandeau « À relancer » de /pastoral/suivi : non confiée (alerte aux Référents soins pastoraux, 7 jours par défaut), et confiée sans suite — RDV sans date fixée ou suivi de nouveau converti sans premier contact (alerte au référent en charge, 14 jours par défaut).",
    category: "Suivi pastoral",
    screenshotTitle: "Paramètres du suivi pastoral",
    screenshotFile: "guide-care-parametres.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "none" },
  },
  {
    name: "Accompagnants du suivi pastoral",
    description: "Depuis /pastoral/suivi/parametres, section « Accompagnants » : tout membre du MSDP est accompagnant par défaut (décochez pour en écarter un, sans retirer les demandes déjà en cours) ; ajoutez aussi un STAR d'un autre département qui accompagne effectivement (il peut être retiré de la même façon). Un STAR qui rejoint le MSDP devient accompagnant automatiquement.",
    category: "Suivi pastoral",
    screenshotTitle: "Accompagnants du suivi pastoral",
    screenshotFile: "guide-care-accompagnants.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "none" },
  },
  {
    name: "Supprimer une demande",
    description: "Sur la fiche d'une demande de rendez-vous pastoral, d'un suivi de nouveau converti ou d'une demande d'intégration, le bouton « Supprimer » efface définitivement la demande, son historique et ses notifications (par exemple un doublon, un test, ou à la demande de la personne). Une demande dont est issu un suivi ou un rendez-vous ne peut être supprimée qu'après eux : la fiche indique lesquels.",
    category: "Suivi pastoral",
    screenshotTitle: "Supprimer une demande",
    screenshotFile: "guide-care-suppression.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Statistiques du suivi pastoral",
    description: "Visualisez depuis /pastoral/suivi/statistiques les volumes de demandes de RDV par état, par référent et les motifs de rejet, ainsi que les statistiques du suivi MSDP (entonnoir, délais, jalons du suivi des arrivants).",
    category: "Suivi pastoral",
    screenshotTitle: "Statistiques du suivi pastoral",
    screenshotFile: "guide-care-stats.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "none" },
  },

  // ── Comptabilité ─────────────────────────────────────────────────────────
  {
    name: "Envoyer une demande financière",
    description: "Déposez une note de frais ou une demande d'avance de budget depuis /finances/demandes/nouvelle. Un titulaire de profil pastoral peut également soumettre, indépendamment de son rôle global. Tant que la comptabilité ne l'a pas prise en charge (« En attente »), « Modifier » sur la demande permet d'en corriger le type, l'intitulé, le département, le montant et la description ; la comptabilité est prévenue. Après la remise d'une avance (ou d'une note de frais payée sans pièce), déposez vos factures et le montant dépensé dans le bloc « Justificatifs » de la demande : rendez le reliquat, ou « Demandez le complément » si vous avez dépensé plus. Des relances partent chaque semaine tant que les factures manquent.",
    category: "Comptabilité",
    screenshotTitle: "Nouvelle demande financière",
    screenshotFile: "guide-comptabilite-demande.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Traiter les demandes financières",
    description: "Consultez et traitez les notes de frais et avances de budget depuis /finances/demandes : confirmez le paiement ou refusez avec un motif. Le compteur « À justifier » liste ensuite les avances en attente de factures : acceptez, renvoyez avec un motif, dispensez, puis confirmez la restitution d'un reliquat (« Rendu sur » une caisse l'ajoute à la trésorerie). Les délais de relance se règlent en bas de la liste ; le filtre « Arriéré » réclame les justificatifs des avances versées avant la mise en service. Les Ministres et Resp. département voient leurs propres demandes en lecture seule.",
    category: "Comptabilité",
    screenshotTitle: "Gestion des demandes financières",
    screenshotFile: "guide-comptabilite-gestion.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "read", DEPARTMENT_HEAD: "read", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "edit" },
  },
  {
    name: "Statistiques comptables",
    description: "Visualisez le total des demandes financières sur l'année en cours depuis /finances/statistiques, par statut et par département. Le « Suivi de l'argent versé » range chaque euro versé dans une seule case (justifié, rendu, à rendre, à justifier, Navette, avant le suivi) : les cases s'additionnent au montant versé, avec un taux de justification par département.",
    category: "Comptabilité",
    screenshotTitle: "Statistiques comptables",
    screenshotFile: "guide-comptabilite-stats.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "edit" },
  },
  {
    name: "Navette : suivi du budget",
    description: "Dans « Finances », l'écran « Navette » suit le budget de la navette comme un relevé de compte : la comptabilité saisit le solde de départ et les abondements, l'équipe navette déclare chaque dépense (carburant, location, caution, péage…) avec son justificatif, en photo ou en document. Pas de validation : la dépense compte aussitôt, et la comptabilité est prévenue. L'auteur corrige ou supprime sa ligne pendant 48 heures ; tout changement est conservé dans l'historique. Choisissez une période pour voir les entrées, les sorties et le solde. Une dépense payée de sa poche se rembourse depuis la ligne (« Demander le remboursement ») ; les avances de budget versées à la Navette s'ajoutent toutes seules. L'accès est ouvert à la comptabilité et aux membres d'un département de fonction « Navette » : ajouter quelqu'un à ce département lui donne ces droits.",
    category: "Comptabilité",
    screenshotTitle: "Navette",
    screenshotFile: "guide-navette.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "edit", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "edit" },
  },
  {
    name: "Trésorerie de l'église",
    description: "Dans « Finances », l'écran « Trésorerie » tient l'argent que l'église détient elle-même — caisse, coffre, compte en ligne — comme un relevé de compte : chaque entrée et chaque sortie, et le solde après chaque ligne. Après le culte, « Collecte » enregistre en une fois les dîmes, offrandes et offrandes spéciales, le total des espèces par catégorie et les chèques un par un, comptés par deux personnes. « Remise » inscrit le dépôt au compte commun avec son bordereau et sort de la caisse les chèques cochés. Les paiements de notes de frais et les abondements de la navette payés depuis une caisse s'ajoutent tout seuls. Le budget annuel par catégorie se compare au réalisé ; un dépassement est signalé. Une fois vérifié, un mois se clôture et ne se modifie plus (seul un Admin le rouvre, avec un motif). Le compte bancaire commun n'est pas suivi ici. Accès : Comptable, Admin, Super Admin.",
    category: "Comptabilité",
    screenshotTitle: "Trésorerie",
    screenshotFile: "guide-tresorerie.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "edit" },
  },
  {
    name: "Pilotage financier d'une autre église",
    description: "Une église peut confier ses comptes à la compta d'une autre, sans y créer de rôle. Son Admin ouvre « Paramètres de l'église », bloc « Pilotage financier », « Confier les comptes », choisit les droits (Consultation, Pilotage partiel, Pilotage complet, ou à la carte) et transmet le code affiché, valable 24 heures et une seule fois. L'Admin de l'autre église touche « Saisir un code reçu », lit ce qui lui est confié, puis choisit des personnes ou toute l'équipe compta. Dans « Finances », le bandeau « Vous tenez les comptes de… » dit toujours quels comptes sont affichés et permet d'en changer ; « Vue régionale » montre ce qui attend dans chaque église. Chaque église peut y mettre fin à tout moment : l'accès cesse aussitôt et les écritures restent dans l'église. Rouvrir un mois clôturé, la page de dons et la trésorerie de la librairie ne se confient jamais.",
    category: "Comptabilité",
    screenshotTitle: "Vue régionale",
    screenshotFile: "guide-pilotage-financier.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "edit" },
  },
  // ── Candidatures au service ─────────────────────────────────────────────
  {
    name: "Candidatures au service (Vie des STAR)",
    description: "Le formulaire public « Servir » recueille les fiches des personnes qui veulent servir. Dans « Candidatures », l'équipe Vie des STAR (PVS) les étudie et les oriente vers un ou plusieurs départements ; le responsable ou le Ministre du département accueille la personne, qui passe en observation (3 mois par défaut) et peut déjà être planifiée, puis il la confirme ou la renvoie au PVS avec un motif. Avant la fin de l'observation, puis chaque semaine sans décision, le département et le PVS reçoivent un rappel. Après l'envoi de sa fiche, le candidat choisit un créneau d'entretien (voir « Entretiens des candidats ») ; la liste montre « Entretien le … » ou « À planifier » avec sa raison. Le bouton « Paramètres », ouvert à toute l'équipe PVS et à l'Admin, règle la durée d'observation, la conservation des fiches, le délai de relance « À planifier » et l'adresse email du PVS. Accès : l'équipe PVS et l'Admin voient toutes les fiches ; un responsable ou un Ministre voit celles orientées vers ses départements.",
    category: "Membres",
    screenshotTitle: "Candidatures",
    screenshotFile: "guide-candidatures.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "read", DEPARTMENT_HEAD: "read", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Entretiens des candidats",
    description: "Depuis « Candidatures », le bouton « Gérer les entretiens » ouvre les créneaux proposés aux candidats. « Ajouter des créneaux » en crée un, ou une série (du … au …, jours de la semaine, plage horaire, 30 min par défaut), avec la personne de l'équipe Vie des STAR qui reçoit et un lieu ou un lien de visio ; chaque créneau reste modifiable ou retirable seul. Après l'envoi de sa fiche, le candidat choisit un créneau libre (un seul candidat par créneau) ou indique qu'aucun ne lui convient ; il reçoit un email avec son lien « mon rendez-vous » pour changer ou annuler jusqu'à 24 h avant, et un rappel la veille, comme la personne qui le reçoit. Sans rendez-vous, la fiche est « À planifier » : le PVS est relancé tous les 14 jours (réglable) et les candidats sont invités par email quand de nouveaux créneaux s'ouvrent. Sur la fiche, le bloc « Entretien » permet de fixer, déplacer ou annuler le rendez-vous, d'inviter le candidat, puis, l'heure passée, de noter l'issue : réalisé, absent ou excusé (deux absences d'affilée sont signalées). Déplacer ou retirer un créneau réservé prévient le candidat ; une candidature non retenue annule son rendez-vous avec un message neutre.",
    category: "Membres",
    screenshotTitle: "Entretiens",
    screenshotFile: "guide-candidatures-entretiens.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Formulaire de candidature",
    description: "Depuis « Candidatures », le bouton « Formulaire de candidature » ouvre le formulaire « Servir » de votre église, rangé en sections (« Qui es-tu ? », « Adresse et contact »…). Ajoutez une question (texte, choix, oui/non, nombre, date, adresse…), reformulez-la, rendez-la obligatoire, faites-la apparaître selon une réponse précédente, déplacez-la ou supprimez-la ; ajoutez ou renommez une section. Le prénom, le nom, la date de naissance, le téléphone, l'email et la photo sont requis par les candidatures : leur libellé se change, pas leur présence, et le candidat donne toujours au moins un téléphone ou un email. « Libellé sur la fiche » et « Afficher dans le PDF » règlent la fiche lue par l'équipe et son PDF. Tout reste en brouillon jusqu'à « Mettre en ligne » (vérifiez d'abord l'onglet « Aperçu ») ; « Abandonner le brouillon » revient à la version en ligne. Une candidature déjà reçue s'affiche et s'imprime toujours telle qu'elle a été remplie. Accès : l'Admin et les responsables ou adjoints du PVS modifient ; le reste de l'équipe PVS consulte.",
    category: "Membres",
    screenshotTitle: "Formulaire de candidature",
    screenshotFile: "guide-candidatures.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  // ── Formulaires ─────────────────────────────────────────────────────────
  {
    name: "Formulaires : créer et publier",
    description: "Depuis Agenda › « Formulaires », créez une inscription, une participation ou un sondage. Onglet Construction : ajoutez les questions (texte, choix avec places, liste, oui/non, nombre, date, email, téléphone, note de 1 à 5, consentement), réordonnez-les, et faites apparaître une question seulement selon une réponse précédente. Onglet Réglages : qui peut répondre (tout le monde par le lien, ou les comptes connectés de l'église), sondage anonyme, dates d'ouverture et de fin, nombre maximal de réponses, liste d'attente, durée de conservation (12 mois par défaut, 24 au plus). Un formulaire public demande toujours l'email du répondant (question ajoutée d'office). Vérifiez dans l'Aperçu, publiez, puis « Copier le lien ». L'onglet Réponses liste les réponses, permet d'en annuler une et d'exporter le tout ; « Dupliquer » repart d'un formulaire existant. Dès qu'il y a des réponses, on ne supprime plus une question répondue ni ne baisse des places sous les réponses reçues.",
    category: "Formulaires",
    screenshotTitle: "Construction d'un formulaire",
    screenshotFile: "guide-forms-builder.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Formulaires : inscriptions à sessions (PCNC)",
    description: "Dans une inscription, le bloc « Sessions et niveaux » de la Construction déclare des sessions d'une ou deux journées et leurs niveaux, chacun avec ses places ; la question « Session et niveau » s'ajoute d'office. Hors niveau d'entrée, on demande « Avez-vous suivi le niveau précédent ? », à titre indicatif. Avec la liste d'attente (Réglages), une personne qui vise un niveau complet attend ; dès qu'une place se libère, elle lui est proposée et elle a le délai choisi (48 h par défaut) pour l'accepter, sinon la place passe à la suivante. Toujours dans Réglages, « Intervenants » désigne les formateurs, chacun sur tout le formulaire ou sur certaines sessions et certains niveaux. L'onglet Présence coche matin et après-midi pour chaque jour ; l'export reprend session, niveau et présences. Le formulaire se clôture le lendemain de la dernière session.",
    category: "Formulaires",
    screenshotTitle: "Sessions et niveaux",
    screenshotFile: "guide-forms-sessions.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Formulaires : résultats et participation",
    description: "L'onglet Résultats regroupe les réponses confirmées par question : barres avec effectifs et pourcentages, places des ateliers, note moyenne, total d'un nombre, réponses libres listées sans nom. Aucune identité n'y apparaît, même pour un sondage nominatif ; l'export ajoute une feuille « Résultats ». Pour une participation, l'encart « Compter les participants » ajoute d'un clic « Je viens » et « Nombre d'accompagnants » : les résultats donnent alors le total des participants, accompagnants compris. Dans Réglages, « Événement rattaché » relie la participation à un événement d'église ou de billetterie : le formulaire apparaît sur la page de l'événement.",
    category: "Formulaires",
    screenshotTitle: "Résultats d'un formulaire",
    screenshotFile: "guide-forms-results.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Répondre à un formulaire",
    description: "Ouvrez le lien reçu, ou le formulaire depuis la page d'un événement. Sans compte, vous recevez un accusé de réception par email avec le lien « Gérer ma réponse » pour la modifier ou l'annuler tant que le formulaire est ouvert ; « Retrouver ma réponse » renvoie ce lien à votre adresse. Avec un compte, rouvrez le formulaire ou « Formulaires › Mes réponses ». En liste d'attente, une place qui se libère vous est proposée par notification ou par email : acceptez-la ou déclinez-la avant la date indiquée. Un sondage anonyme n'enregistre ni votre nom, ni votre adresse, ni votre compte.",
    category: "Formulaires",
    screenshotTitle: "Page de réponse",
    screenshotFile: "guide-forms-answer.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "edit", REPORTER: "edit", STAR: "edit", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "edit" },
  },
  {
    name: "Intervenant : inscrits et présence",
    description: "Si le secrétariat vous a désigné intervenant d'une inscription (formateur PCNC par exemple), « Formulaires » liste les formulaires où vous intervenez. L'onglet Inscrits montre les personnes de vos sessions et niveaux, sans leurs coordonnées ; l'onglet Présence coche matin et après-midi pour chaque jour, à plusieurs en même temps (la feuille se met à jour toute seule) ; l'onglet Résultats donne les chiffres de votre périmètre. Vous n'exportez ni ne modifiez rien ; votre accès s'arrête à la clôture du formulaire.",
    category: "Formulaires",
    screenshotTitle: "Feuille de présence",
    screenshotFile: "guide-forms-attendance.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "edit", REPORTER: "edit", STAR: "edit", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "edit" },
  },
  {
    name: "Billetterie : événements et inscriptions",
    description: "Depuis Agenda › « Billetterie », l'administration crée un événement ouvert au public (Nuit de la traversée, concert…) et en confie la conduite à une équipe : organisateur, trésorier, accueil, restauration, observateur — n'importe quel compte de l'église, STAR compris. L'organisateur règle la jauge et les places, les tarifs par âge, les options (repas, t-shirt…, avec des groupes au choix unique comme « repas adulte ou enfant », des choix obligatoires et des options proposées seulement avec une autre, comme un dessert avec le repas adulte), les moyens de paiement (Wero, Revolut, PayPal, virement sur un IBAN propre à l'événement, espèces, chèque) et les règles d'annulation, puis partage le lien public (QR code fourni). Chacun s'inscrit sans compte et reçoit ses billets par email, avec un lien pour gérer sa réservation. Le trésorier confirme les paiements déclarés (« J'ai payé »), encaisse et rembourse ; les options non réglées sont libérées à la date limite. Avant d'annoncer l'ouverture, l'organisateur peut repartir de zéro : onglet « Paramètres », « Purger les réservations de test » supprime toutes les réservations et ce qui en dépend (paiements, passages, ventes sur place) après un aperçu et la recopie du nom court, sans toucher au paramétrage, à l'équipe, au site ni au billet.",
    category: "Événements",
    screenshotTitle: "Billetterie",
    screenshotFile: "guide-billetterie.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Site d'événement",
    description: "Depuis l'onglet « Site » d'un événement de billetterie, l'organisateur et le rôle Communication composent un site public dans les couleurs de l'événement : thème (cinq couleurs, polices, logo, fond uni, dégradé ou image), pages (jusqu'à 8, dont les pages automatiques Billetterie, Menus et Infos pratiques) et blocs (texte, images, galerie, palette de couleurs, cartes, à faire / à éviter, pictogrammes, questions fréquentes, boutons, bannière). Un contrôle de lisibilité refuse les textes illisibles sur leur fond. Les images se déposent dans l'éditeur (JPEG, PNG, WebP ou SVG, 8 Mo au plus, 16 à 8000 px) avec un texte alternatif obligatoire pour les personnes qui ne voient pas l'image ; elles sont redimensionnées en plusieurs tailles et un SVG est converti en image. Les boutons mènent à une page, à un lien externe en https, à un email, à un numéro de téléphone, à une ancre de la même page (un identifiant que vous donnez à une bande ou un bloc) ou à l'inscription, en style plein, contour ou discret ; le bandeau d'accueil et la bannière peuvent porter leur propre bouton. « Aperçu plein écran » montre le site en Mobile, Tablette ou Ordinateur. « Publier » le met en ligne sur l'adresse du site : un avertissement vous dit si le site ne sera pas encore accessible (sites non activés par l'administrateur de l'église, événement en brouillon, adresse non configurée), mais la publication reste possible. Après la clôture, le site affiche « Événement terminé » pendant la durée réglée (30 jours par défaut), puis disparaît. Seul l'organisateur peut demander un domaine dédié (par exemple fete.exemple.org) : il crée deux enregistrements DNS, clique sur « Vérifier », puis la plateforme approuve le domaine. Quand l'administrateur de l'église a activé les sites, un assistant IA connecté (actions confirmées) peut modifier le thème, les pages et les blocs (plusieurs changements d'un coup, tout ou rien), ajouter des images depuis une adresse https ou un fichier, les supprimer si elles ne servent plus, publier ou dépublier, toujours après un aperçu et votre accord. Il peut aussi dupliquer un événement en brouillon (paramétrage, options, plats, postes et site, sans inscrits, paiements ni IBAN, à ressaisir) pour préparer l'édition suivante, et exporter ou importer un événement entre deux instances de Koinonia.",
    category: "Événements",
    screenshotTitle: "Billetterie",
    screenshotFile: "guide-billetterie.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Billetterie : contrôle des entrées et restauration",
    description: "Avec un rôle Accueil, l'écran « Contrôle » de l'événement scanne les billets, codes de réservation et badges (Entrée, Sortie ou Auto), cherche un nom, compte +1 / −1 avec un motif et ajoute une personne sur place : le compteur de présents suit la jauge et alerte à 90 % et 100 %. Avec un rôle Restauration, l'écran « Restauration » compose le menu (plats, allergènes, stock), distribue les repas en scannant le billet ou l'étiquette, encaisse ce qui reste à régler, vend sur place et imprime les étiquettes de préparation. Les deux écrans fonctionnent sans réseau et se synchronisent au retour de la connexion. L'organisateur compose l'équipe dans l'onglet « Équipe » : postes, personnes retrouvées par département ou par nom, horaires, avec un planning par poste qu'il modifie à tout moment. Une affectation apparaît dans « Mon planning » avec son badge.",
    category: "Événements",
    screenshotTitle: "Contrôle des entrées",
    screenshotFile: "guide-billetterie-controle.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "edit", REPORTER: "edit", STAR: "edit", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "edit" },
  },
  {
    name: "Page de dons et slide",
    description: "Depuis « Page de dons » (/finances/dons), paramétrez la page publique où chacun trouve comment donner : don en ligne, virement (IBAN vérifié, copiable en un geste), chèques et espèces dans l'enveloppe de l'accueil, reçu fiscal, verset. L'aperçu se met à jour en direct ; activez la page puis enregistrez. « Slide de projection » affiche le QR code vers la page : téléchargez-la en PNG ou projetez-la en plein écran (Échap pour sortir). « Message WhatsApp » prépare le message « Dîmes / Offrandes » à diffuser, prêt à copier. Tout changement de coordonnées bancaires est signalé à la comptabilité.",
    category: "Comptabilité",
    screenshotTitle: "Page de dons",
    screenshotFile: "guide-page-dons.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "edit" },
  },

  {
    name: "Installer l'application",
    description: "Installez Koinonia sur votre téléphone ou votre ordinateur : une icône sur l'écran d'accueil, l'application en plein écran et, sur iPhone, les notifications. « Installer l'application » (menu du compte, carte de l'Accueil ou adresse /installer) reconnaît votre appareil et n'affiche que vos étapes ; sur Android et sur ordinateur, un bouton installe en un appui. Le lien se partage sur WhatsApp, même à quelqu'un qui ne s'est pas encore connecté, et un QR code permet de passer de l'ordinateur au téléphone.",
    category: "Profil",
    screenshotTitle: "Installer l'application",
    screenshotFile: "guide-install-app.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "edit", REPORTER: "edit", STAR: "edit", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "edit" },
  },
  {
    name: "Assistant (Nia ou Koï)",
    description: "Touchez la bulle du personnage, en bas à droite de l'écran, et posez votre question avec vos mots : « je suis pas dispo dimanche », « je sers quand ? ». L'assistant répond selon votre rôle, avec un bouton qui ouvre le bon écran, et peut afficher vos propres informations (prochain service, demandes en cours…) sans jamais en montrer plus que vos écrans. Les questions fréquentes de l'écran où vous êtes sont proposées. « Utile » / « Pas utile » aide à l'améliorer ; une question sans réponse est transmise, sans votre nom, pour compléter l'aide. Rien n'est conservé à la fermeture, et aucune question ne quitte Koinonia. Choisissez Nia ou Koï dans « Mon profil ». « × » la réduit en languette sur le bord de l'écran. Si l'assistant n'est pas activé pour votre église, ce guide reste accessible depuis le menu de votre compte.",
    category: "Profil",
    screenshotTitle: "Assistant",
    screenshotFile: "guide-assistant.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "edit", REPORTER: "edit", STAR: "edit", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "edit" },
  },
  {
    name: "Administrer l'assistant",
    description: "Le Super Admin active l'assistant pour toute l'instance dans « Assistant » (Configuration) et suit son usage. L'onglet « Questions à traiter » regroupe les questions restées sans réponse ou jugées « Pas utile », anonymes : « Répondre » ajoute une fiche à la base, « Rattacher à une fiche » en fait une formulation d'une fiche existante, « Classer hors sujet » la classe. La réponse sert dès la question suivante. L'onglet « Base » permet de corriger, masquer ou rétablir les fiches fournies et d'en ajouter ; une mise à jour de Koinonia ne les efface pas. L'Admin d'une église peut couper l'assistant pour son église dans « Paramètres de l'église ».",
    category: "Profil",
    screenshotTitle: "Administration de l'assistant",
    screenshotFile: "guide-assistant-admin.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Messages de l'administration",
    description: "Un bandeau en haut de Koinonia affiche les messages de votre église ou de Koinonia qui vous concernent (maintenance, consigne, nouveautés). « Lire » ouvre le message complet ; la croix le ferme sur tous vos appareils (un message urgent reste affiché jusqu'à la fin de sa période). Vous les recevez aussi dans la cloche, et par email ou sur votre appareil selon « Mes notifications ».",
    category: "Profil",
    screenshotTitle: "Messages de l'administration",
    screenshotFile: "guide-system-messages.png",
    access: { SUPER_ADMIN: "read", ADMIN: "read", SECRETARY: "read", MINISTER: "read", DEPARTMENT_HEAD: "read", DISCIPLE_MAKER: "read", REPORTER: "read", STAR: "read", PASTORAL_CARE_REFERENT: "read", ACCOUNTANT: "read" },
  },
  {
    name: "Notifications sur le téléphone",
    description: "Recevez les notifications de Koinonia en bandeau sur votre téléphone ou votre ordinateur. Sur iPhone, installez d'abord Koinonia sur l'écran d'accueil : la page « Installer l'application » (menu du compte) montre les étapes de votre appareil. Dans « Mes notifications », touchez « Activer les notifications sur cet appareil », puis choisissez domaine par domaine ce qui arrive par email et sur l'appareil.",
    category: "Profil",
    screenshotTitle: "Notifications sur l'appareil",
    screenshotFile: "guide-notifications-push.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "edit", REPORTER: "edit", STAR: "edit", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "edit" },
  },

  // ── Emplois ──────────────────────────────────────────────────────────────
  {
    name: "Offres, recherches d'emploi & freelance",
    description: "L'espace Offres (/ressources/offres) a deux onglets : « Opportunités » (emplois, stages, alternances et missions freelance) et « Profils disponibles » (personnes en recherche et freelances). Filtrez par type avec les pastilles, cherchez par métier, entreprise ou ville, et retrouvez vos annonces avec « Mes publications ». Touchez une publication pour l'ouvrir dans le panneau de détail : postuler, modifier, marquer comme pourvue ou retirer. Un seul bouton « Publier » propose les quatre sortes d'annonces. Le point « Nouveau » signale les opportunités parues depuis votre dernière visite. Fonctionnalité ouverte à tous les comptes de l'église.",
    category: "Emplois",
    screenshotTitle: "Offres et recherches d'emploi",
    screenshotFile: "guide-emplois-liste.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "edit", REPORTER: "edit", STAR: "edit", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "edit" },
  },
  {
    name: "Modération des annonces",
    description: "Dans l'espace Offres, la modération dispose d'un filtre d'état (Actives, Retirées, Toutes) qui fait apparaître les annonces retirées, expirées ou pourvues. Depuis le panneau de détail, elle retire, republie ou supprime toute offre, recherche ou mission publiée par un autre compte. Une annonce retirée par la modération ne peut pas être remise en ligne par son auteur.",
    category: "Emplois",
    screenshotTitle: "Modération des annonces",
    screenshotFile: "guide-emplois-moderation.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },

  // ── Intégration ──────────────────────────────────────────────────────────
  {
    name: "Demandes d'intégration (familles)",
    description: "Suivez les demandes d'intégration de nouvelles familles depuis /personnes/integration/dossiers : assignez un berger, faites avancer le statut, filtrez les demandes en attente. L'étiquette « Adresse non rattachée » signale une adresse qu'aucune famille ne couvre. Accessible aussi, par appartenance de département (fonction Intégration) ou en tant que berger assigné, indépendamment du rôle global. Quand l'église propose le choix de l'intention, une demande « Découvrir » ou « Être accompagné·e » n'a ni adresse ni famille : l'équipe intégration prend contact, puis clique « Terminer l'accompagnement » (statut « Accompagnement terminé », compté à part, jamais relancé) ; elle peut aussi affecter une famille après le contact, ou rouvrir la demande.",
    category: "Intégration",
    screenshotTitle: "Demandes d'intégration",
    screenshotFile: "guide-integration-demandes.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Attente, relances et renvoi d'une demande",
    description: "Sur la fiche d'une demande, « À recontacter plus tard » (la personne souhaite être recontactée ultérieurement, ou reste injoignable pour l'instant) et « Transmettre au département mission » (adresse hors zone, réservé à l'équipe intégration) sortent la demande de la file « À traiter » sans la perdre. Une fois le délai réglé écoulé, la demande apparaît dans le bandeau « À relancer » et toute l'équipe intégration est notifiée ; après avoir relancé, cliquez « Consigner une relance » pour remettre le décompte à zéro, puis « Reprendre le suivi » quand la personne ou le département mission a répondu. Un berger peut mettre en attente les demandes qui lui sont confiées, ou les « Renvoyer à l'intégration » avec une raison s'il ne peut pas les suivre. Un abandon exige un motif (numéro inconnu, injoignable, ne souhaite plus être contacté·e…). Chaque changement est conservé dans l'historique en bas de fiche. Les nouveaux arrivants peuvent aussi choisir, dès le formulaire d'accueil, d'être recontactés plus tard.",
    category: "Intégration",
    screenshotTitle: "Attente et relances",
    screenshotFile: "guide-integration-attente.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Paramètres intégration (délais de relance)",
    description: "Depuis /personnes/integration/parametres, rangé en trois onglets (« Jalons du suivi », « Formulaire d'accueil », « Relances »), chacun avec son bouton Enregistrer. Dans « Relances », réglez les deux délais au-delà desquels une demande en attente est signalée comme à relancer : l'attente de recontact (60 jours par défaut) et l'attente du département mission (30 jours par défaut). Dans « Formulaire d'accueil », réglez le texte d'information sur les données affiché avant la case de consentement du formulaire d'accueil (texte simple ; par défaut : conservation 24 mois sans activité) et l'interrupteur « Proposer le choix de l'intention » (Découvrir, Être accompagné·e, Rejoindre une Famille ; l'adresse du formulaire est alors réservée à « Rejoindre une Famille »). Accessible à l'Admin, au Secrétaire et au responsable du département intégration.",
    category: "Intégration",
    screenshotTitle: "Paramètres intégration",
    screenshotFile: "guide-integration-parametres.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Bergers de famille",
    description: "Gérez la liste des bergers de famille et leurs affectations depuis /personnes/integration/bergers. Réservé à l'accès complet (Admin, Secrétaire, équipe Intégration) : un berger voit les demandes de ses familles, mais ne gère pas les affectations.",
    category: "Intégration",
    screenshotTitle: "Bergers de famille",
    screenshotFile: "guide-integration-bergers.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Suivi des arrivants & statistiques d'intégration",
    description: "Suivez les jalons de chaque arrivant depuis /personnes/integration/suivi (jalons et étapes paramétrés dans l'onglet « Jalons du suivi » de /personnes/integration/parametres : libellé, étapes, seuil « au moins N », équipes qui cochent) et consultez les statistiques (jalons atteints et en cours, délai médian, cohortes par mois, délais, abandons) depuis /personnes/integration/stats.",
    category: "Intégration",
    screenshotTitle: "Suivi des arrivants et statistiques d'intégration",
    screenshotFile: "guide-integration-stats.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Portail des nouveaux",
    description: "La page publique des nouveaux arrivants, consultable sans compte depuis une adresse et un QR code qui ne changent jamais. Préparez-la depuis /personnes/portail-accueil : onglet « Contenu » (couleurs, images avec texte alternatif, pages et blocs, aperçu aux largeurs mobile, tablette et ordinateur), onglet « Diffusion » (adresse à copier, QR code en PNG haute définition et SVG). « Enregistrer le brouillon » ne change rien pour le public ; « Publier » et « Retirer » sont réservés à l'administration, au secrétariat et au responsable du département intégration, les membres de l'équipe d'intégration préparant les contenus. Les boutons mènent aux formulaires existants et sont masqués quand la démarche est indisponible ; la chaîne WhatsApp n'apparaît qu'avec l'adresse d'une chaîne (jamais un lien de groupe). Un assistant IA connecté avec la case des actions peut aussi lire et préparer le portail (thème, pages, blocs, images) et le publier ou le retirer si vous en avez le droit, chaque changement après un aperçu et votre accord.",
    category: "Intégration",
    screenshotTitle: "Portail des nouveaux",
    screenshotFile: "guide-portail-accueil.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Guide du conseiller",
    description: "Le guide privé de formation de l'équipe d'accueil, depuis /personnes/integration/guide : sommaire en chapitres et sous-chapitres, recherche, documents à télécharger. Il est lu par les membres des départements intégration et MSDP et par les bergers de famille, quel que soit leur rôle ; il est rédigé et publié par le responsable du département intégration, l'administration et le secrétariat (« Rédiger le guide » : brouillon, aperçu « Voir comme un lecteur », « Publier », « Retirer »). Les lecteurs ne voient que la version publiée. Rien n'est public, rien n'est indexé ni gardé hors ligne, et aucun suivi individuel de lecture n'est tenu. N'y écrivez aucune coordonnée personnelle. Les rédacteurs peuvent aussi le préparer avec un assistant IA connecté (chapitres, blocs, images et PDF, publication), après un aperçu et leur accord ; un lecteur n'y a pas accès par ce moyen, et l'assistant ne lit aucun dossier d'intégration.",
    category: "Intégration",
    screenshotTitle: "Guide du conseiller",
    screenshotFile: "guide-conseiller.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "read", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },

  // ── Audio ────────────────────────────────────────────────────────────────
  {
    name: "(re)Écouter les cultes",
    description: "Depuis /medias/audio, retrouvez la bibliothèque des cultes publiés : recherche par titre, orateur, type ou période, lecture avec vitesse ajustable et reprise d'écoute, partage d'un lien par culte ou par séquence. Accessible à tout membre connecté, quel que soit son rôle.",
    category: "Audio",
    screenshotTitle: "Bibliothèque d'écoute",
    screenshotFile: "guide-audio-library.png",
    access: { SUPER_ADMIN: "read", ADMIN: "read", SECRETARY: "read", MINISTER: "read", DEPARTMENT_HEAD: "read", DISCIPLE_MAKER: "read", REPORTER: "read", STAR: "read", PASTORAL_CARE_REFERENT: "read", ACCOUNTANT: "read" },
  },
  {
    name: "Production audio (dépôt, découpage, publication)",
    description: "Depuis l'onglet Production de /medias/audio, déposez les séquences enregistrées, ajustez leur ordre et leurs noms, puis publiez le culte pour le rendre disponible dans la bibliothèque et via un lien partageable. Réservé aux rôles de gestion et aux membres du département de captation audio.",
    category: "Audio",
    screenshotTitle: "File d'attente Production audio",
    screenshotFile: "guide-audio-production.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Paramètres audio",
    description: "Depuis l'onglet Paramètres de /medias/audio, définissez la couverture par défaut des cultes et le modèle de séquences appliqué aux nouveaux dépôts. Le département de captation se configure comme une fonction de département, dans Configuration → Départements → Fonctions.",
    category: "Audio",
    screenshotTitle: "Paramètres audio",
    screenshotFile: "guide-audio-parametres.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Dépublier un culte",
    description: "Un culte publié par erreur peut être retiré de la bibliothèque. Volontairement plus restreint que la publication : réservé aux Super Admin et Admin, ou au responsable du département de captation audio.",
    category: "Audio",
    screenshotTitle: "Dépublication d'un culte",
    screenshotFile: "guide-audio-depublier.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Cycle de vie des offres",
    description: "Une offre publiée ne reste plus en ligne indéfiniment. Après 60 jours sans modification, son auteur est relancé par email et par notification pour confirmer qu'elle est toujours d'actualité — un bandeau et un bouton « Confirmer l'offre » apparaissent alors dans le détail de l'offre. Sans réponse sous 14 jours, l'offre est archivée automatiquement. Toute modification de l'offre vaut confirmation.",
    category: "Emplois",
    screenshotTitle: "Relance d'une offre d'emploi",
    screenshotFile: "guide-emplois-relance.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "edit", REPORTER: "edit", STAR: "edit", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "edit" },
  },
  {
    name: "Récapitulatif WhatsApp",
    description: "Dans l'onglet « Opportunités », le bouton « WhatsApp » compose un message texte résumant les offres et missions affichées (pastilles de type et recherche respectées) et ouvre WhatsApp avec ce message, prêt à envoyer dans un groupe ; l'icône voisine le copie à la place. Les coordonnées de contact déposées par l'auteur n'y figurent pas : le message renvoie vers l'application.",
    category: "Emplois",
    screenshotTitle: "Récapitulatif WhatsApp des offres",
    screenshotFile: "guide-emplois-whatsapp.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "edit", DEPARTMENT_HEAD: "edit", DISCIPLE_MAKER: "edit", REPORTER: "edit", STAR: "edit", PASTORAL_CARE_REFERENT: "edit", ACCOUNTANT: "edit" },
  },
  {
    name: "Export Excel des demandes",
    description: "Exportez la liste des demandes d'intégration au format Excel. Le fichier contient exactement les demandes affichées à l'écran : les filtres actifs sont respectés. Les notes internes, le motif d'abandon et l'adresse postale en sont exclus. Réservé aux rôles qui voient l'ensemble des demandes de l'église, et tracé dans le journal d'audit.",
    category: "Intégration",
    screenshotTitle: "Export des demandes d'intégration",
    screenshotFile: "guide-integration-export.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "edit", SECRETARY: "edit", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Référence de l'API",
    description: "Depuis Administration → Plateforme → API, consultez la référence de toutes les routes de l'API (accès requis, paramètres, corps, réponses), générée depuis le code. Lecture seule.",
    category: "Administration",
    screenshotTitle: "Référence de l'API",
    screenshotFile: "guide-api.png",
    access: { SUPER_ADMIN: "read", ADMIN: "none", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
  {
    name: "Sauvegardes et export de configuration",
    description: "Depuis /plateforme/backups, déclenchez une sauvegarde de la base et exportez la configuration de l'église (structure des ministères et départements, comptes et rôles) au format JSON. Sert aussi à monter un environnement de test ou de formation.",
    category: "Administration",
    screenshotTitle: "Sauvegardes et export de configuration",
    screenshotFile: "guide-admin-backups.png",
    access: { SUPER_ADMIN: "edit", ADMIN: "none", SECRETARY: "none", MINISTER: "none", DEPARTMENT_HEAD: "none", DISCIPLE_MAKER: "none", REPORTER: "none", STAR: "none", PASTORAL_CARE_REFERENT: "none", ACCOUNTANT: "none" },
  },
];

const ROLES: readonly RoleKey[] = ALL_ROLES;

function AccessBadge({ level }: { readonly level: AccessLevel }) {
  switch (level) {
    case "edit":
      return <StatusChip tone="success" icon={Pencil}>Édition</StatusChip>;
    case "read":
      return <StatusChip tone="info" icon={Eye}>Lecture</StatusChip>;
    case "none":
      return <StatusChip tone="neutral" icon={Ban}>Pas d&apos;accès</StatusChip>;
  }
}

/**
 * Capture d'ecran d'une fonctionnalite, hebergee sur la release `guide-assets`.
 *
 * Les captures sont publiees a la main, en decalage avec le code : une
 * fonctionnalite documentee avant que sa capture n'existe affichait jusqu'ici
 * l'icone d'image cassee du navigateur. On rend ce cas explicite et sobre
 * plutot que de laisser croire a un bug.
 */
function Screenshot({
  file,
  title,
  onZoom,
}: {
  readonly file: string;
  readonly title: string;
  readonly onZoom: (image: { src: string; alt: string }) => void;
}) {
  const [failed, setFailed] = useState(false);
  const src = `${GUIDE_ASSETS_BASE}/${file}`;

  if (failed) {
    return (
      <div className="w-full aspect-video bg-surface-sunken rounded-control border border-dashed border-line flex items-center justify-center">
        <span className="text-xs text-ink-subtle">Capture à venir</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onZoom({ src, alt: title })}
      className="w-full aspect-video bg-surface-sunken rounded-control border border-line overflow-hidden cursor-zoom-in group"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={title}
        className="w-full h-full object-contain transition-transform group-hover:scale-105"
        loading="lazy"
        onError={() => setFailed(true)}
      />
    </button>
  );
}

export default function GuideContent({ defaultRole }: GuideContentProps) {
  const [activeRole, setActiveRole] = useState<RoleKey>(defaultRole);
  const [zoomedImage, setZoomedImage] = useState<{ src: string; alt: string } | null>(null);

  useEffect(() => {
    if (!zoomedImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomedImage(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomedImage]);
  const router = useRouter();

  const visibleFeatures = FEATURES.filter((f) => f.access[activeRole] !== "none");
  const categories = Array.from(new Set(visibleFeatures.map((f) => f.category)));

  return (
    <div>
      {/* Bouton tour guide interactif */}
      <div className="mb-6 flex flex-wrap items-center gap-3 rounded-card bg-brand-soft p-4">
        <div className="flex-1">
          <h2 className="text-sm font-semibold text-ink">Découvrir l&apos;interface</h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Lancez une visite guidée pour découvrir les fonctionnalités principales.
          </p>
        </div>
        <Button onClick={() => router.push(paths.dashboard({ tour: "1" }))} type="button" className="shrink-0">
          <CirclePlay aria-hidden="true" className="size-4" strokeWidth={1.75} />
          Lancer la visite guidée
        </Button>
      </div>

      {/* Onglets par rôle */}
      <div className="mb-6 flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {ROLES.map((role) => (
          <button
            key={role}
            onClick={() => setActiveRole(role)}
            type="button"
            aria-pressed={activeRole === role}
            className={`-mb-px inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-3 font-display text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${
              activeRole === role
                ? "border-brand text-brand-text"
                : "border-transparent text-ink-muted hover:text-ink"
            }`}
          >
            {ROLE_LABELS[role]}
          </button>
        ))}
      </div>

      {/* Description du rôle */}
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-brand-text">{ROLE_LABELS[activeRole]}</h2>
        <p className="text-sm text-ink-muted mt-1">{ROLE_DESCRIPTIONS[activeRole]}</p>
        {activeRole === "MINISTER" && (
          <p className="text-xs text-ink-muted mt-2 italic">
            * Le ministre a accès uniquement aux départements de son ministère assigné.
          </p>
        )}
        {activeRole === "SUPER_ADMIN" && (
          <p className="text-xs text-ink-muted mt-2 italic">
            * Les dashboards Secrétariat, Demandes visuels et Demandes réseaux sociaux sont visibles selon l&apos;appartenance au département concerné (fonction système) — ces deux derniers regroupés sous le menu « Communication & Production ».
          </p>
        )}
      </div>

      {/* Fonctionnalités par catégorie */}
      <div className="space-y-8">
        {categories.map((category) => (
          <section key={category}>
            <h3 className="text-base font-semibold text-ink mb-4 border-b pb-2">{category}</h3>
            <div className="grid gap-6 sm:grid-cols-2">
              {visibleFeatures.filter((f) => f.category === category).map((feature) => (
                <div key={feature.name} className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-ink">{feature.name}</h4>
                    <AccessBadge level={feature.access[activeRole]} />
                  </div>
                  <p className="text-xs text-ink-muted">{feature.description}</p>
                  <Screenshot
                    file={feature.screenshotFile}
                    title={feature.screenshotTitle}
                    onZoom={setZoomedImage}
                  />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* Modale zoom image */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim cursor-zoom-out p-4"
          role="none"
          onClick={(e) => { if (e.target === e.currentTarget) setZoomedImage(null); }}
        >
          <IconButton
            icon={X}
            onClick={() => setZoomedImage(null)}
            aria-label="Fermer"
            className="absolute right-4 top-4 bg-surface shadow-float"
          />
          <div className="max-w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomedImage.src}
              alt={zoomedImage.alt}
              className="block max-w-full max-h-[90vh] object-contain rounded-card shadow-overlay"
            />
          </div>
        </div>
      )}
    </div>
  );
}
