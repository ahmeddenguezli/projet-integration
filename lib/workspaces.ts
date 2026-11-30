import type { Account, HelpCard, IconName, NavItem, PortalContext } from "@/lib/portal";
import { getServiceHref, serviceGroups } from "@/lib/services";

export type WorkspaceRole = "student" | "professor" | "department" | "director";

export type WorkspaceRecord = {
  id?: string;
  title: string;
  detail: string;
  date: string;
  status: string;
  category: string;
  href?: string;
};

export type WorkspacePageDefinition = {
  slug: string;
  title: string;
  description: string;
  searchPlaceholder: string;
  filters: string[];
  columns: [string, string, string];
  rows: WorkspaceRecord[];
  action?: string;
  stats?: { label: string; value: string; note: string }[];
};

export type WorkspaceDefinition = {
  role: WorkspaceRole;
  segment: string;
  account: Account;
  nav: NavItem[];
  help: HelpCard;
  context: PortalContext;
  stats: { label: string; value: string; note: string }[];
  priorities: { title: string; detail: string; href: string }[];
};

const item = (label: string, href: string, icon: IconName): NavItem => ({
  label,
  href,
  icon,
});

const studentNav = [
  item("Vue d’ensemble", "/", "layout-dashboard"),
  item("Emploi du temps", "/emploi-du-temps", "calendar-days"),
  item("Cours", "/cours", "book-open"),
  item("Examens", "/examens", "clipboard-list"),
  item("Notes et résultats", "/notes", "chart"),
  item("Absences", "/absences", "user-check"),
  item("Stages et offres", "/stages", "briefcase"),
  item("Offres de stage et d’emploi", "/offres", "briefcase"),
  item("Documents", "/documents", "files"),
  item("Demandes", "/demandes", "clipboard-list"),
  item("Réclamations", "/reclamations", "clipboard-list"),
  item("Annonces", "/annonces", "megaphone-nav"),
  item("Messagerie", "/messagerie", "message-square"),
  item("Bibliothèque", "/bibliotheque", "book-open"),
  item("Plans d’études", "/plans-etudes", "graduation-cap"),
  item("Événements", "/evenements", "users"),
  item("Tous les services", "/services", "grid"),
];

export const workspaces: Record<WorkspaceRole, WorkspaceDefinition> = {
  student: {
    role: "student",
    segment: "",
    account: {
      name: "Amira Ben Youssef",
      role: "Étudiante",
      initials: "AB",
      campus: "ISET de Radès",
      spaceEyebrow: "MON ESPACE",
    },
    nav: studentNav,
    help: {
      title: "Besoin d’aide ?",
      body: "Le service de scolarité vous accompagne.",
      action: "Contacter le support →",
    },
    context: {
      badge: "Étudiante",
      linkLabel: "Tous les services",
      linkHref: "/services",
    },
    stats: [
      { label: "Moyenne générale", value: "14,8 / 20", note: "+0,6 point depuis le S2" },
      { label: "Cours ce semestre", value: "6", note: "30 crédits à valider" },
      { label: "Absences", value: "2", note: "1 séance à justifier" },
      { label: "Demandes", value: "2", note: "1 en cours de traitement" },
    ],
    priorities: [
      { title: "Bases de données", detail: "Aujourd’hui à 08:30 · Salle B204", href: "/emploi-du-temps" },
      { title: "Déposer un justificatif", detail: "Réseaux · échéance le 13 octobre", href: "/absences" },
      { title: "Examens du semestre 3", detail: "Calendrier publié · du 4 au 16 janvier", href: "/examens" },
    ],
  },
  professor: {
    role: "professor",
    segment: "professeur",
    account: {
      name: "Leïla Mansour",
      role: "Professeure",
      initials: "LM",
      campus: "ISET de Radès",
      spaceEyebrow: "ESPACE ENSEIGNANT",
    },
    nav: [
      item("Tableau de bord", "/professeur", "layout-dashboard"),
      item("Mon planning", "/professeur/emploi-du-temps", "calendar-days"),
      item("Mes cours", "/professeur/cours", "book-open"),
      item("Mes étudiants", "/professeur/etudiants", "users"),
      item("Examens", "/professeur/examens", "clipboard-list"),
      item("Saisie des notes", "/professeur/notes", "chart"),
      item("Suivi des absences", "/professeur/absences", "user-check"),
      item("Annonces", "/professeur/annonces", "megaphone-nav"),
      item("Messagerie", "/professeur/messagerie", "message-square"),
      item("Documents", "/professeur/documents", "files"),
    ],
    help: {
      title: "Assistance pédagogique",
      body: "Contactez le service des études pour vos cours et évaluations.",
      action: "Contacter le service →",
    },
    context: { badge: "Professeure", linkLabel: "Mes cours", linkHref: "/professeur/cours" },
    stats: [
      { label: "Cours cette semaine", value: "12", note: "Sur 3 unités d’enseignement" },
      { label: "Étudiants suivis", value: "86", note: "Groupes TI2 A et B" },
      { label: "Notes à saisir", value: "18", note: "Contrôle continu · avant le 20 oct." },
      { label: "Messages non lus", value: "4", note: "2 nouveaux depuis hier" },
    ],
    priorities: [
      { title: "Bases de données · TI2 A", detail: "Aujourd’hui à 08:30 · Salle B204", href: "/professeur/emploi-du-temps" },
      { title: "Saisie des notes", detail: "18 copies restantes · échéance le 20 octobre", href: "/professeur/notes" },
      { title: "Réunion pédagogique", detail: "Jeudi 15 octobre à 14:00 · Salle des enseignants", href: "/professeur/annonces" },
    ],
  },
  department: {
    role: "department",
    segment: "chef-departement",
    account: {
      name: "Sami Trabelsi",
      role: "Chef de département",
      initials: "ST",
      campus: "Département Technologies de l’informatique",
      spaceEyebrow: "ESPACE RESPONSABLE",
    },
    nav: [
      item("Tableau de bord", "/chef-departement", "layout-dashboard"),
      item("Gestion académique", "/chef-departement/gestion-academique", "graduation-cap"),
      item("Étudiants", "/chef-departement/etudiants", "users"),
      item("Équipe enseignante", "/chef-departement/equipe", "user-check"),
      item("Comptes du département", "/chef-departement/utilisateurs", "users"),
      item("Plannings", "/chef-departement/emploi-du-temps", "calendar-days"),
      item("Examens et jurys", "/chef-departement/examens", "clipboard-list"),
      item("Validations", "/chef-departement/validations", "check"),
      item("Notes à valider", "/chef-departement/notes", "chart"),
      item("Candidatures", "/chef-departement/applications", "briefcase"),
      item("Réclamations", "/chef-departement/reclamations", "clipboard-list"),
      item("Annonces", "/chef-departement/annonces", "megaphone-nav"),
      item("Messagerie", "/chef-departement/messagerie", "message-square"),
      item("Documents", "/chef-departement/documents", "files"),
    ],
    help: {
      title: "Support de scolarité",
      body: "L’équipe administrative est disponible pour le suivi du département.",
      action: "Contacter la scolarité →",
    },
    context: { badge: "Chef de département", linkLabel: "Gestion académique", linkHref: "/chef-departement/gestion-academique" },
    stats: [
      { label: "Étudiants inscrits", value: "428", note: "4 niveaux · 12 groupes" },
      { label: "Enseignants", value: "24", note: "18 permanents · 6 vacataires" },
      { label: "Dossiers à valider", value: "7", note: "3 demandes prioritaires" },
      { label: "Examens planifiés", value: "16", note: "Session de janvier 2027" },
    ],
    priorities: [
      { title: "Valider les groupes de TP", detail: "3 groupes en attente · TI2", href: "/chef-departement/validations" },
      { title: "Réunion du conseil de département", detail: "Mercredi 14 octobre à 10:00", href: "/chef-departement/annonces" },
      { title: "Calendrier des examens", detail: "Vérifier 2 conflits de salles", href: "/chef-departement/examens" },
    ],
  },
  director: {
    role: "director",
    segment: "directeur",
    account: {
      name: "Nadia Kammoun",
      role: "Directrice",
      initials: "NK",
      campus: "ISET de Radès",
      spaceEyebrow: "ESPACE DIRECTION",
    },
    nav: [
      item("Tableau de bord", "/directeur", "layout-dashboard"),
      item("Gestion académique", "/directeur/gestion-academique", "graduation-cap"),
      item("Départements", "/directeur/departements", "building"),
      item("Salles", "/directeur/salles", "building"),
      item("Comptes institutionnels", "/directeur/utilisateurs", "users"),
      item("Inscriptions", "/directeur/inscriptions", "users"),
      item("Indicateurs", "/directeur/indicateurs", "chart"),
      item("Calendrier académique", "/directeur/calendrier", "calendar-days"),
      item("Validations", "/directeur/validations", "check"),
      item("Notes à valider", "/directeur/notes", "chart"),
      item("Candidatures", "/directeur/applications", "briefcase"),
      item("Réclamations", "/directeur/reclamations", "clipboard-list"),
      item("Annonces", "/directeur/annonces", "megaphone-nav"),
      item("Messagerie", "/directeur/messagerie", "message-square"),
      item("Documents", "/directeur/documents", "files"),
    ],
    help: {
      title: "Administration",
      body: "Le secrétariat de direction peut vous aider pour les dossiers en cours.",
      action: "Contacter le secrétariat →",
    },
    context: { badge: "Direction", linkLabel: "Gestion académique", linkHref: "/directeur/gestion-academique" },
    stats: [
      { label: "Étudiants inscrits", value: "2 846", note: "Année universitaire 2026–2027" },
      { label: "Départements", value: "6", note: "Programmes de formation actifs" },
      { label: "Dossiers en attente", value: "12", note: "À examiner cette semaine" },
      { label: "Taux de présence", value: "92 %", note: "Moyenne des 30 derniers jours" },
    ],
    priorities: [
      { title: "Dossiers de réinscription", detail: "8 dossiers à examiner avant vendredi", href: "/directeur/inscriptions" },
      { title: "Conseil scientifique", detail: "Mardi 20 octobre à 09:00", href: "/directeur/annonces" },
      { title: "Bilan de rentrée", detail: "Indicateurs départementaux disponibles", href: "/directeur/indicateurs" },
    ],
  },
};

const records = (rows: [string, string, string, string, string][]): WorkspaceRecord[] =>
  rows.map(([title, detail, date, status, category]) => ({ title, detail, date, status, category }));

const serviceRecords: WorkspaceRecord[] = serviceGroups.flatMap((group) =>
  group.links.map((link) => ({
    title: link.label,
    detail: group.title,
    date: "Accès direct",
    status: "Disponible",
    category: group.title,
    href: getServiceHref(link.slug),
  })),
);

const pageDefinitions: Record<string, Omit<WorkspacePageDefinition, "slug">> = {
  services: {
    title: "Tous les services",
    description: "Accédez rapidement aux services de scolarité, de pédagogie et de vie du campus.",
    searchPlaceholder: "Rechercher un service…",
    filters: ["Toutes", ...serviceGroups.map((group) => group.title)],
    columns: ["Service", "Rubrique", "Accès"],
    rows: serviceRecords,
  },
  profile: {
    title: "Mon profil",
    description: "Consultez les informations de votre compte et de votre parcours à l’ISET de Radès.",
    searchPlaceholder: "Rechercher dans les informations…",
    filters: ["Tous", "Personnel", "Scolarité"],
    columns: ["Information", "Détails", "Mise à jour"],
    action: "Modifier mes coordonnées",
    rows: records([
      ["Amira Ben Youssef", "Étudiante · TI2 · Groupe A", "Année 2026–2027", "Actif", "Personnel"],
      ["Identifiant étudiant", "2024-TI-0187", "Inscription validée le 18 sept.", "Vérifié", "Scolarité"],
      ["Coordonnées", "amira.benyoussef@iset.rnu.tn · +216 55 234 890", "Dernière mise à jour · 2 sept.", "À jour", "Personnel"],
      ["Adresse", "Radès, Ben Arous, Tunisie", "Dossier étudiant", "Vérifié", "Personnel"],
    ]),
  },
  "emploi-du-temps": {
    title: "Emploi du temps",
    description: "Planning de la semaine du 12 au 16 octobre 2026 · Groupe TI2 A.",
    searchPlaceholder: "Rechercher un cours ou une salle…",
    filters: ["Tous", "Cours", "TD", "TP"],
    columns: ["Séance", "Enseignant · salle", "Date et horaire"],
    rows: records([
      ["Bases de données · TP", "Leïla Mansour · Salle B204", "Lundi 12 oct. · 08:30–10:00", "Confirmé", "TP"],
      ["Développement web · TD", "Hatem Gharbi · Salle B108", "Lundi 12 oct. · 10:15–11:45", "Confirmé", "TD"],
      ["Anglais technique", "Salma Khelifi · Salle A102", "Lundi 12 oct. · 14:00–15:30", "Confirmé", "Cours"],
      ["Programmation Java · TP", "Mourad Azaiez · Labo 3", "Mardi 13 oct. · 08:30–10:00", "Confirmé", "TP"],
      ["Mathématiques", "Sana Jaziri · Salle C103", "Mercredi 14 oct. · 10:15–11:45", "Salle modifiée", "Cours"],
    ]),
  },
  examens: {
    title: "Examens et évaluations",
    description: "Calendrier des contrôles continus et des examens de la session de janvier.",
    searchPlaceholder: "Rechercher une matière…",
    filters: ["Tous", "À venir", "Publié", "Salle à confirmer"],
    columns: ["Évaluation", "Matière · groupe", "Date"],
    rows: records([
      ["Contrôle continu", "Bases de données · TI2 A", "Jeudi 22 oct. · 10:15", "Publié", "À venir"],
      ["Devoir surveillé", "Développement web · TI2 A", "Mardi 27 oct. · 08:30", "Publié", "À venir"],
      ["Examen final", "Programmation Java · TI2 A", "Lundi 4 janv. 2027 · 08:30", "Salle à confirmer", "Salle à confirmer"],
      ["Examen final", "Mathématiques · TI2 A", "Mercredi 6 janv. 2027 · 14:00", "Publié", "À venir"],
    ]),
  },
  notes: {
    title: "Notes et résultats",
    description: "Résultats disponibles pour le semestre 3. Les notes provisoires restent susceptibles de validation.",
    searchPlaceholder: "Rechercher une matière ou une évaluation…",
    filters: ["Tous", "Contrôle continu", "TP", "Projet"],
    columns: ["Matière · évaluation", "Enseignant · coefficient", "Résultat"],
    stats: [{ label: "Moyenne du semestre", value: "14,8 / 20", note: "Calcul provisoire · 5 matières" }],
    rows: records([
      ["Bases de données · Contrôle continu", "Leïla Mansour · Coef. 2", "8 oct. 2026", "16 / 20", "Contrôle continu"],
      ["Programmation Java · TP noté", "Mourad Azaiez · Coef. 1", "7 oct. 2026", "15,5 / 20", "TP"],
      ["Mathématiques · Contrôle continu", "Sana Jaziri · Coef. 2", "5 oct. 2026", "13 / 20", "Contrôle continu"],
      ["Développement web · Mini-projet", "Hatem Gharbi · Coef. 2", "En cours", "À venir", "Projet"],
    ]),
  },
  cours: {
    title: "Mes cours",
    description: "Cours du semestre 3, ressources pédagogiques et prochaines échéances.",
    searchPlaceholder: "Rechercher un cours ou un enseignant…",
    filters: ["Tous", "Ressources disponibles", "Échéance proche"],
    columns: ["Cours · enseignant", "Ressources et crédits", "Prochaine échéance"],
    action: "Consulter les supports",
    rows: records([
      ["Bases de données", "Leïla Mansour · 4 crédits · 2 supports", "TP noté · 20 octobre", "Ressources disponibles", "Ressources disponibles"],
      ["Développement web", "Hatem Gharbi · 5 crédits · 4 supports", "Mini-projet · 16 octobre", "Échéance proche", "Échéance proche"],
      ["Programmation Java", "Mourad Azaiez · 4 crédits · 3 supports", "TP · 23 octobre", "Ressources disponibles", "Ressources disponibles"],
      ["Réseaux", "Yassine Ben Salem · 4 crédits · 2 supports", "Compte rendu · 29 octobre", "Ressources disponibles", "Ressources disponibles"],
    ]),
  },
  annonces: {
    title: "Annonces",
    description: "Informations officielles de la scolarité, des départements et de la vie du campus.",
    searchPlaceholder: "Rechercher une annonce…",
    filters: ["Toutes", "Scolarité", "Département", "Vie étudiante"],
    columns: ["Annonce", "Publié par", "Publication"],
    rows: records([
      ["Examens du S3 : calendrier publié", "Service de la scolarité", "9 oct. 2026", "Important", "Scolarité"],
      ["Réunion du club robotique", "Vie étudiante", "8 oct. 2026", "Nouveau", "Vie étudiante"],
      ["Mise à jour des salles de TP", "Département TI", "7 oct. 2026", "Information", "Département"],
      ["Forum des clubs · 15 octobre", "Vie étudiante", "6 oct. 2026", "Nouveau", "Vie étudiante"],
    ]),
  },
  messagerie: {
    title: "Messagerie",
    description: "Échanges avec vos enseignants et les services de l’établissement.",
    searchPlaceholder: "Rechercher une conversation…",
    filters: ["Toutes", "Non lues", "Enseignants", "Administration"],
    columns: ["Conversation", "Dernier message", "Reçu"],
    action: "Nouveau message",
    rows: records([
      ["Leïla Mansour · Bases de données", "Le corrigé du TP est disponible dans les supports.", "Aujourd’hui · 09:12", "Non lu", "Enseignants"],
      ["Scolarité · Attestation", "Votre demande a bien été prise en compte.", "Hier · 15:40", "Lu", "Administration"],
      ["Hatem Gharbi · Développement web", "Pensez à déposer le mini-projet avant vendredi.", "10 oct. · 11:06", "Lu", "Enseignants"],
      ["Groupe TI2 A", "Salma : le cours de jeudi aura lieu en salle A102.", "9 oct. · 17:20", "Lu", "Enseignants"],
    ]),
  },
  documents: {
    title: "Documents",
    description: "Retrouvez les documents administratifs associés à votre dossier étudiant.",
    searchPlaceholder: "Rechercher un document…",
    filters: ["Tous", "Attestations", "Relevés", "À compléter"],
    columns: ["Document", "Format · taille", "Disponibilité"],
    action: "Demander un document",
    rows: records([
      ["Attestation d’inscription · 2026–2027", "PDF · 124 Ko", "1 oct. 2026", "Disponible", "Attestations"],
      ["Relevé de notes · Semestre 2", "PDF · 218 Ko", "15 juil. 2026", "Disponible", "Relevés"],
      ["Convention de stage", "Dossier à compléter", "Mis à jour le 8 oct.", "À compléter", "À compléter"],
    ]),
  },
  absences: {
    title: "Suivi des absences",
    description: "Consultez vos absences et l’état des justificatifs du semestre 3.",
    searchPlaceholder: "Rechercher un cours…",
    filters: ["Toutes", "Justifiée", "À justifier"],
    columns: ["Cours · date", "Durée · séance", "Justificatif"],
    action: "Préparer un justificatif",
    rows: records([
      ["Mathématiques · 6 octobre", "1 h 30 · Sana Jaziri", "Justificatif accepté", "Justifiée", "Justifiée"],
      ["Réseaux · 9 octobre", "1 h 30 · Yassine Ben Salem", "À déposer avant le 13 oct.", "À justifier", "À justifier"],
    ]),
  },
  stages: {
    title: "Stages",
    description: "Suivez votre stage de perfectionnement et les étapes de votre dossier.",
    searchPlaceholder: "Rechercher dans mes stages…",
    filters: ["Tous", "À préparer", "En cours", "Validé"],
    columns: ["Étape · entreprise", "Détail", "Échéance"],
    action: "Nouvelle demande de stage",
    rows: records([
      ["Stage de perfectionnement", "4 semaines · février 2027", "Convention à préparer", "À préparer", "À préparer"],
      ["Sofrecom · Développement web", "Tunis · Stage d’été · 2e année", "Publiée le 9 oct. 2026", "En cours", "En cours"],
      ["Atelier CV", "Service des stages · salle A203", "20 oct. · 13:30", "Inscription ouverte", "À préparer"],
    ]),
  },
  applications: {
    title: "Candidatures aux offres",
    description: "Suivez les candidatures déposées auprès des offres rattachées à votre périmètre.",
    searchPlaceholder: "Rechercher un étudiant ou une offre…",
    filters: ["Tous", "Soumise", "En cours", "Acceptée", "Refusée"],
    columns: ["Étudiant · offre", "Détail", "Déposée le"],
    action: "Traiter une candidature",
    rows: records([]),
  },
  offres: {
    title: "Offres de stage et d’emploi",
    description: "Offres partagées par le service des stages et les entreprises partenaires.",
    searchPlaceholder: "Rechercher une offre ou une entreprise…",
    filters: ["Toutes", "Stage", "Emploi", "Tunis"],
    columns: ["Poste · entreprise", "Lieu · contrat", "Publication"],
    action: "Enregistrer mes critères",
    rows: records([
      ["Développeur web junior · Sofrecom", "Tunis · Stage · 4 semaines", "9 oct. 2026", "Nouvelle", "Stage"],
      ["Technicien support informatique · Telnet", "Ariana · Stage PFE", "7 oct. 2026", "Nouvelle", "Stage"],
      ["Assistant développeur Java · Ooredoo", "Tunis · Emploi étudiant", "2 oct. 2026", "À consulter", "Emploi"],
    ]),
  },
  demandes: {
    title: "Mes demandes",
    description: "Consultez l’avancement des démarches adressées aux services de l’ISET.",
    searchPlaceholder: "Rechercher une demande…",
    filters: ["Toutes", "En cours", "Validée", "À compléter"],
    columns: ["Demande · référence", "Service destinataire", "Déposée le"],
    action: "Nouvelle demande",
    rows: records([
      ["Attestation de présence · N° 2481", "Scolarité", "9 oct. 2026", "En cours", "En cours"],
      ["Convention de stage · N° 2463", "Service des stages", "7 oct. 2026", "Validée", "Validée"],
      ["Relevé de notes · N° 2410", "Scolarité", "30 sept. 2026", "Disponible", "Validée"],
    ]),
  },
  reclamations: {
    title: "Mes réclamations",
    description: "Déposez une réclamation et suivez son traitement par le service compétent.",
    searchPlaceholder: "Rechercher une réclamation…",
    filters: ["Toutes", "En attente", "En cours", "Résolue"],
    columns: ["Réclamation", "Détails", "Date et statut"],
    action: "Nouvelle réclamation",
    rows: [],
  },
  bibliotheque: {
    title: "Bibliothèque",
    description: "Catalogue d’ouvrages et ressources documentaires disponibles au campus.",
    searchPlaceholder: "Rechercher un titre ou un auteur…",
    filters: ["Tout le catalogue", "Disponible", "Emprunté"],
    columns: ["Ouvrage · auteur", "Cote · emplacement", "Disponibilité"],
    action: "Consulter les règles de prêt",
    rows: records([
      ["Bases de données : conception et mise en œuvre · Delobel", "005.74 DEL · Rayon Informatique", "Retour attendu le 21 oct.", "Emprunté", "Emprunté"],
      ["HTML et CSS : maîtriser le développement web · Duckett", "006.7 DUC · Rayon Informatique", "Disponible · 2 exemplaires", "Disponible", "Disponible"],
      ["Algorithmique : techniques fondamentales · Cormen", "005.1 COR · Rayon Informatique", "Disponible · 1 exemplaire", "Disponible", "Disponible"],
    ]),
  },
  "plans-etudes": {
    title: "Plans d’études",
    description: "Structure des unités d’enseignement et crédits de la filière Technologies de l’informatique.",
    searchPlaceholder: "Rechercher une unité d’enseignement…",
    filters: ["Tous", "Semestre 3", "Semestre 4"],
    columns: ["Unité d’enseignement", "Matières · crédits", "Semestre"],
    rows: records([
      ["Développement informatique", "Programmation Java · 4 crédits", "Semestre 3", "En cours", "Semestre 3"],
      ["Technologies web", "Développement web · 5 crédits", "Semestre 3", "En cours", "Semestre 3"],
      ["Systèmes et réseaux", "Réseaux · 4 crédits", "Semestre 3", "En cours", "Semestre 3"],
      ["Conception des systèmes", "Analyse · 3 crédits", "Semestre 4", "À venir", "Semestre 4"],
    ]),
  },
  evenements: {
    title: "Événements du campus",
    description: "Rencontres, ateliers et activités organisés à l’ISET de Radès.",
    searchPlaceholder: "Rechercher un événement…",
    filters: ["Tous", "Vie étudiante", "Atelier", "Conférence"],
    columns: ["Événement", "Lieu · organisateur", "Date"],
    action: "Proposer un événement",
    rows: records([
      ["Forum des clubs", "Hall central · Vie étudiante", "Jeudi 15 oct. · 12:00", "Inscription libre", "Vie étudiante"],
      ["Atelier CV et préparation d’entretien", "Salle A203 · Service des stages", "Mardi 20 oct. · 13:30", "Places disponibles", "Atelier"],
      ["Rencontre métiers du numérique", "Amphithéâtre · Département TI", "Jeudi 29 oct. · 10:00", "Inscription ouverte", "Conférence"],
    ]),
  },
  "gestion-academique": {
    title: "Gestion académique",
    description: "Vue de suivi des parcours, groupes et opérations pédagogiques de l’établissement.",
    searchPlaceholder: "Rechercher un dossier ou un groupe…",
    filters: ["Tous", "À traiter", "En cours", "Validé"],
    columns: ["Dossier · unité", "Responsable · détail", "Mise à jour"],
    action: "Créer une annonce",
    rows: records([
      ["Répartition des groupes · TI2", "Département TI · 12 groupes", "Mis à jour le 10 oct.", "À traiter", "À traiter"],
      ["Calendrier des contrôles continus", "6 départements · Semestre 3", "Mis à jour le 9 oct.", "En cours", "En cours"],
      ["Offre de formation 2026–2027", "Direction des études · 18 parcours", "Validée le 18 sept.", "Validé", "Validé"],
    ]),
  },
  equipe: {
    title: "Équipe enseignante",
    description: "Enseignants et intervenants rattachés au département Technologies de l’informatique.",
    searchPlaceholder: "Rechercher un enseignant…",
    filters: ["Tous", "Permanent", "Vacataire"],
    columns: ["Enseignant · spécialité", "Contact · groupes", "Disponibilité"],
    action: "Ajouter un intervenant",
    rows: records([
      ["Leïla Mansour · Bases de données", "leila.mansour@iset.rnu.tn · TI2 A/B", "Bureau B12", "Permanent", "Permanent"],
      ["Hatem Gharbi · Développement web", "hatem.gharbi@iset.rnu.tn · TI2 A", "Bureau C08", "Permanent", "Permanent"],
      ["Mourad Azaiez · Programmation Java", "mourad.azaiez@iset.rnu.tn · TI2 A/B", "Vacataire · mardi", "Vacataire", "Vacataire"],
    ]),
  },
  etudiants: {
    title: "Suivi des étudiants",
    description: "Dossiers pédagogiques et groupes du département Technologies de l’informatique.",
    searchPlaceholder: "Rechercher un nom ou un identifiant…",
    filters: ["Tous", "TI1", "TI2", "Dossier à suivre"],
    columns: ["Étudiant · identifiant", "Groupe · moyenne", "Suivi"],
    action: "Exporter la liste",
    rows: records([
      ["Amira Ben Youssef · 2024-TI-0187", "TI2 · Groupe A · 14,8 / 20", "Dossier à jour", "Actif", "TI2"],
      ["Youssef Gharbi · 2024-TI-0204", "TI2 · Groupe A · 11,2 / 20", "Rendez-vous pédagogique proposé", "À suivre", "Dossier à suivre"],
      ["Rania Jlassi · 2025-TI-0042", "TI1 · Groupe B · 13,6 / 20", "Dossier à jour", "Actif", "TI1"],
    ]),
  },
  validations: {
    title: "Validations à examiner",
    description: "Dossiers nécessitant une vérification ou un avis de votre part.",
    searchPlaceholder: "Rechercher un dossier…",
    filters: ["Tous", "Prioritaire", "En attente", "Complété"],
    columns: ["Dossier", "Demandeur · service", "Reçu le"],
    action: "Examiner le dossier",
    rows: records([
      ["Répartition des groupes TP · TI2", "Leïla Mansour · Département TI", "10 oct. 2026", "Prioritaire", "Prioritaire"],
      ["Demande de changement de groupe · N° 0831", "Rania Jlassi · Scolarité", "9 oct. 2026", "En attente", "En attente"],
      ["Calendrier des contrôles continus", "Département Génie électrique", "7 oct. 2026", "Complété", "Complété"],
    ]),
  },
  departements: {
    title: "Départements",
    description: "Synthèse des départements et de leurs effectifs pour l’année universitaire 2026–2027.",
    searchPlaceholder: "Rechercher un département…",
    filters: ["Tous", "Technologie", "Gestion"],
    columns: ["Département", "Responsable · effectif", "Programmes"],
    rows: records([
      ["Technologies de l’informatique", "Sami Trabelsi · 428 étudiants", "3 parcours", "Actif", "Technologie"],
      ["Génie électrique", "Mouna Khelifi · 362 étudiants", "2 parcours", "Actif", "Technologie"],
      ["Sciences économiques et gestion", "Fethi Saidi · 517 étudiants", "4 parcours", "Actif", "Gestion"],
      ["Génie mécanique", "Walid Ben Amor · 341 étudiants", "2 parcours", "Actif", "Technologie"],
    ]),
  },
  salles: {
    title: "Gestion des salles",
    description: "Consultez les salles de l’établissement et ajoutez de nouvelles salles avec leur capacité.",
    searchPlaceholder: "Rechercher une salle ou un bâtiment…",
    filters: ["Toutes"],
    columns: ["Salle", "Bâtiment", "Capacité"],
    rows: [],
  },
  utilisateurs: {
    title: "Gestion des comptes",
    description: "Gérez les accès institutionnels et les affectations académiques de votre périmètre.",
    searchPlaceholder: "Rechercher un nom, e-mail ou matricule…",
    filters: ["Tous", "Étudiant", "Enseignant", "Chef de département"],
    columns: ["Nom · rôle", "Département · parcours", "État du compte"],
    rows: [],
  },
  inscriptions: {
    title: "Inscriptions",
    description: "Suivi des inscriptions et réinscriptions pour l’année universitaire 2026–2027.",
    searchPlaceholder: "Rechercher un dossier ou étudiant…",
    filters: ["Tous", "À examiner", "Validée", "Pièce manquante"],
    columns: ["Dossier · étudiant", "Filière · niveau", "Dernière mise à jour"],
    rows: records([
      ["Réinscription · 2024-TI-0187 · Amira Ben Youssef", "Technologies de l’informatique · TI2", "18 sept. 2026", "Validée", "Validée"],
      ["Inscription · 2026-GE-0312 · Kais Ayadi", "Génie électrique · GE1", "10 oct. 2026", "Pièce manquante", "Pièce manquante"],
      ["Réinscription · 2023-GM-0114 · Mariem Saidi", "Génie mécanique · GM3", "9 oct. 2026", "À examiner", "À examiner"],
    ]),
  },
  indicateurs: {
    title: "Indicateurs de l’établissement",
    description: "Repères consolidés de suivi de l’activité académique · données de rentrée 2026.",
    searchPlaceholder: "Rechercher un indicateur…",
    filters: ["Tous", "Effectifs", "Pédagogie", "Vie étudiante"],
    columns: ["Indicateur", "Valeur · période", "Évolution"],
    rows: records([
      ["Effectif total", "2 846 étudiants · rentrée 2026", "Année 2026–2027", "+4,2 %", "Effectifs"],
      ["Taux de présence moyen", "92 % · 30 derniers jours", "Au 12 oct. 2026", "+1,1 point", "Pédagogie"],
      ["Taux de réussite · année précédente", "78 % · toutes filières", "Année 2025–2026", "+2,8 points", "Pédagogie"],
      ["Participation aux clubs", "612 étudiants inscrits", "Rentrée 2026", "+9 %", "Vie étudiante"],
    ]),
  },
  calendrier: {
    title: "Calendrier académique",
    description: "Dates clés de l’année universitaire 2026–2027.",
    searchPlaceholder: "Rechercher une période…",
    filters: ["Toutes", "Pédagogie", "Examens", "Congés"],
    columns: ["Période", "Détail", "Dates"],
    rows: records([
      ["Semestre 1 · cours", "Cours et contrôles continus", "14 sept. – 19 déc. 2026", "En cours", "Pédagogie"],
      ["Vacances d’hiver", "Interruption des cours", "21 déc. 2026 – 2 janv. 2027", "À venir", "Congés"],
      ["Examens du semestre 1", "Session principale", "4 – 16 janv. 2027", "À venir", "Examens"],
      ["Semestre 2 · cours", "Reprise des enseignements", "18 janv. – 15 mai 2027", "À venir", "Pédagogie"],
    ]),
  },
  "messagerie-professionnelle": {
    title: "Messagerie",
    description: "Échanges de travail avec les étudiants, les équipes et les services administratifs.",
    searchPlaceholder: "Rechercher une conversation…",
    filters: ["Toutes", "Non lues", "Étudiants", "Administration"],
    columns: ["Conversation", "Dernier message", "Reçu"],
    action: "Nouveau message",
    rows: records([
      ["TI2 A · Bases de données", "Le corrigé du TP est disponible dans les supports.", "Aujourd’hui · 09:12", "Non lu", "Étudiants"],
      ["Sami Trabelsi · Département TI", "Merci de confirmer les groupes de TP avant jeudi.", "Hier · 16:04", "Non lu", "Administration"],
      ["Service de la scolarité", "Calendrier des examens · version mise à jour.", "10 oct. · 13:20", "Lu", "Administration"],
    ]),
  },
};

const rolePageOverrides: Partial<Record<WorkspaceRole, Record<string, string>>> = {
  professor: {
    cours: "Mes enseignements",
    notes: "Saisie des notes",
    absences: "Appel et absences",
    "emploi-du-temps": "Mon planning",
    documents: "Ressources pédagogiques",
  },
  department: {
    examens: "Examens et jurys",
    "emploi-du-temps": "Plannings du département",
    absences: "Suivi des absences",
    documents: "Documents du département",
  },
  director: {
    examens: "Calendrier des examens",
    "emploi-du-temps": "Calendrier des activités",
    documents: "Documents de direction",
  },
};

const roleRecords: Partial<Record<WorkspaceRole, Partial<Record<string, WorkspaceRecord[]>>>> = {
  student: {
    profile: records([
      ["Amira Ben Youssef", "Étudiante · TI2 · Groupe A", "Année 2026–2027", "Actif", "Personnel"],
      ["Identifiant étudiant", "2024-TI-0187", "Inscription validée le 18 sept.", "Vérifié", "Scolarité"],
      ["Coordonnées", "amira.benyoussef@iset.rnu.tn · +216 55 234 890", "Dernière mise à jour · 2 sept.", "À jour", "Personnel"],
      ["Adresse", "Radès, Ben Arous, Tunisie", "Dossier étudiant", "Vérifié", "Personnel"],
    ]),
  },
  professor: {
    profile: records([
      ["Leïla Mansour", "Professeure · Département Technologies de l’informatique", "Année 2026–2027", "Actif", "Personnel"],
      ["Identifiant enseignant", "ENS-TI-014", "Affectation confirmée le 2 sept.", "Vérifié", "Scolarité"],
      ["Coordonnées", "leila.mansour@iset.rnu.tn · Bureau B12", "Dernière mise à jour · 5 sept.", "À jour", "Personnel"],
    ]),
    cours: records([
      ["Bases de données · TI2 A/B", "Cours magistral et TP · 42 étudiants", "Prochain cours · lundi 08:30", "Enseignement actif", "Enseignement actif"],
      ["Modélisation et SQL · TI2 A", "Travaux pratiques · 21 étudiants", "Support mis à jour le 9 oct.", "Ressources disponibles", "Ressources disponibles"],
      ["Systèmes de gestion de bases · TI2 B", "Cours intégré · 21 étudiants", "Contrôle continu · 22 oct.", "Échéance proche", "Échéance proche"],
    ]),
    notes: records([
      ["Bases de données · Contrôle continu", "TI2 A · 21 copies à corriger", "Saisie avant le 20 oct.", "À saisir", "À saisir"],
      ["Modélisation SQL · TP noté", "TI2 B · 18 copies à corriger", "Saisie avant le 20 oct.", "En cours", "En cours"],
      ["Bases de données · TP1", "TI2 A · 21 étudiants", "Publié le 8 oct. 2026", "Publié", "Publié"],
    ]),
    absences: records([
      ["Bases de données · TI2 A", "Salle B204 · 21 étudiants", "Lundi 12 oct. · 08:30", "Appel à faire", "À faire"],
      ["Modélisation SQL · TI2 B", "Labo 3 · 18 étudiants", "Vendredi 9 oct. · 10:15", "Appel effectué", "Effectué"],
      ["Systèmes de gestion · TI2 A", "Salle B204 · 21 étudiants", "Jeudi 8 oct. · 14:00", "Appel effectué", "Effectué"],
    ]),
  },
  department: {
    profile: records([
      ["Sami Trabelsi", "Chef de département · Technologies de l’informatique", "Année 2026–2027", "Actif", "Personnel"],
      ["Affectation", "Responsable du département TI", "Depuis septembre 2024", "Vérifié", "Scolarité"],
      ["Coordonnées", "sami.trabelsi@iset.rnu.tn · Bureau direction TI", "Dernière mise à jour · 1 sept.", "À jour", "Personnel"],
    ]),
  },
  director: {
    profile: records([
      ["Nadia Kammoun", "Directrice · ISET de Radès", "Année 2026–2027", "Actif", "Personnel"],
      ["Affectation", "Direction de l’établissement", "Depuis septembre 2023", "Vérifié", "Scolarité"],
      ["Coordonnées", "nadia.kammoun@iset.rnu.tn · Secrétariat de direction", "Dernière mise à jour · 1 sept.", "À jour", "Personnel"],
    ]),
  },
};

const roleNavAliases: Partial<Record<WorkspaceRole, Record<string, string>>> = {
  professor: { messagerie: "messagerie-professionnelle" },
  department: { messagerie: "messagerie-professionnelle" },
  director: { messagerie: "messagerie-professionnelle" },
};

export function getWorkspacePage(role: WorkspaceRole, slug: string): WorkspacePageDefinition | undefined {
  const definition = pageDefinitions[slug];
  if (!definition) return undefined;
  const dataSlug = roleNavAliases[role]?.[slug] ?? slug;
  const source = pageDefinitions[dataSlug] ?? definition;
  return {
    ...source,
    slug,
    title: rolePageOverrides[role]?.[slug] ?? source.title,
    rows: [],
    stats: undefined,
  };
}

export function getWorkspaceBySegment(segment: string): WorkspaceDefinition | undefined {
  return Object.values(workspaces).find((workspace) => workspace.segment === segment);
}

export function getRoleProfileHref(workspace: WorkspaceDefinition) {
  return workspace.role === "student" ? "/profil" : `/${workspace.segment}/profil`;
}

export function getWorkspaceDashboardHref(workspace: WorkspaceDefinition) {
  return workspace.role === "student" ? "/" : `/${workspace.segment}`;
}

