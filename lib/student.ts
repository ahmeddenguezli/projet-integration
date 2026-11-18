import type {
  Account,
  HelpCard,
  IconName,
  NavItem,
  PortalContext,
  ServiceGroup,
} from "@/lib/portal";
import { studentNav as studentNavSource } from "@/lib/navigation";
import { serviceGroups } from "@/lib/services";

export const student = {
  name: "Amira Ben Youssef",
  initials: "AB",
  role: "Étudiante",
  campus: "ISET de Radès",
  weather: { temperature: "24°", place: "Radès" },
  greeting: "Bonjour Amira 👋",
  context: "Lundi 12 octobre 2026 · TI2 — Groupe A · Semestre 3",
  nextClass: {
    kicker: "VOTRE JOURNÉE EN UN COUP D’ŒIL",
    title: "Bases de données · 08:30",
    detail: "Salle B204 · Leïla Mansour · 3 cours aujourd’hui",
  },
  stats: [
    {
      label: "Moyenne générale",
      value: "14,8 / 20",
      note: "+0,6 point depuis le S2",
      noteClass: "text-success",
    },
    {
      label: "Cours ce semestre",
      value: "6",
      note: "30 crédits à valider",
      noteClass: "text-muted",
    },
    {
      label: "Absences",
      value: "2",
      note: "1 séance à justifier",
      noteClass: "text-warning",
    },
    {
      label: "Mes demandes",
      value: "2",
      note: "1 en cours de traitement",
      noteClass: "text-muted",
    },
  ],
  grades: [
    {
      title: "Bases de données",
      score: "16 / 20",
      detail: "Contrôle continu · 8 octobre",
    },
    {
      title: "Programmation Java",
      score: "15,5 / 20",
      detail: "TP noté · 7 octobre",
    },
    {
      title: "Mathématiques",
      score: "13 / 20",
      detail: "Contrôle continu · 5 octobre",
    },
  ],
  courses: [
    {
      title: "Bases de données",
      meta: "2 supports",
      detail: "Leïla Mansour · 4 crédits",
    },
    {
      title: "Développement web",
      meta: "1 devoir",
      detail: "Hatem Gharbi · 5 crédits",
    },
    {
      title: "Programmation Java",
      meta: "3 supports",
      detail: "Mourad Azaiez · 4 crédits",
    },
  ],
  absences: [
    {
      title: "Mathématiques · 6 oct.",
      meta: "Justifiée",
      metaClass: "text-success",
      detail: "1 h 30 · Justificatif accepté",
    },
    {
      title: "Réseaux · 9 oct.",
      meta: "À justifier",
      metaClass: "text-warning",
      detail: "1 h 30 · Justificatif à déposer",
    },
  ],
  documents: [
    {
      title: "Attestation d’inscription",
      detail: "PDF · 124 Ko · 1 octobre",
    },
    {
      title: "Relevé de notes · S2",
      detail: "PDF · 218 Ko · 15 juillet",
    },
  ],
  requests: [
    {
      title: "Attestation de présence",
      meta: "En cours",
      metaClass: "text-warning",
      detail: "Demande du 9 octobre · N° 2481",
    },
    {
      title: "Convention de stage",
      meta: "Validée",
      metaClass: "text-success",
      detail: "Demande du 7 octobre · N° 2463",
    },
  ],
};

export type Session = {
  start: string;
  end: string;
  title: string;
  detail: string;
};

const sectionHref: Record<string, string> = {
  "emploi-du-temps": "/#planning",
  "calendrier-des-examens": "/#campus",
  "notes-et-resultats": "/#resultats",
  absences: "/#absences",
  "supports-de-cours": "/#cours",
  stages: "/#stage",
  offres: "/#stage",
  documents: "/#documents",
  demandes: "/#demandes",
  attestation: "/#demandes",
  evenements: "/#campus",
  annonces: "/#campus",
  "mon-profil": "/profil",
};

const serviceIcons: Record<string, IconName> = {
  "Études et pédagogie": "graduation-cap-navy",
  "Stages et avenir": "briefcase-navy",
  "Démarches et services": "clipboard-navy",
  "Vie du campus": "users",
};

function toNavItem(item: { label: string; href: string; icon: string }): NavItem {
  return {
    label: item.label,
    href: item.href,
    icon: item.icon as IconName,
  };
}

export const studentNav: NavItem[] = studentNavSource.map(toNavItem);

export const studentRail: NavItem[] = studentNavSource
  .filter((item) => item.rail)
  .map(toNavItem);

export const studentAccount: Account = {
  name: student.name,
  role: student.role,
  initials: student.initials,
  campus: student.campus,
  spaceEyebrow: "MON ESPACE",
};

export const studentContext: PortalContext = {
  badge: student.role,
  linkLabel: "Tous les services",
  linkHref: "/#services",
};

export const studentHelp: HelpCard = {
  title: "Besoin d’aide ?",
  body: "Le service de scolarité vous accompagne.",
  action: "Contacter le support →",
};

export const studentStats = student.stats.map((stat) => ({
  label: stat.label,
  value: stat.value,
  note: stat.note,
  tone: stat.noteClass.includes("success")
    ? ("success" as const)
    : stat.noteClass.includes("warning")
      ? ("warning" as const)
      : ("muted" as const),
}));

export const studentCourses = student.courses;
export const studentResults = student.grades;

export const studentServices: ServiceGroup[] = serviceGroups.map((group) => ({
  title: group.title,
  icon: serviceIcons[group.title] ?? "grid",
  links: group.links.map((link) => ({
    label: link.label,
    href: sectionHref[link.slug] ?? "/#services",
  })),
}));

export function searchStudentCatalog(query: string) {
  const term = query.trim().toLowerCase();
  if (!term) return [];

  const entries = [
    ...studentNav.map((item) => ({
      label: item.label,
      href: item.href,
      group: "Navigation",
    })),
    ...studentCourses.map((course) => ({
      label: course.title,
      href: "/#cours",
      group: "Cours",
    })),
    ...studentServices.flatMap((group) =>
      group.links.map((link) => ({
        label: link.label,
        href: link.href,
        group: group.title,
      })),
    ),
  ];

  return entries.filter((entry) => entry.label.toLowerCase().includes(term));
}

export const weekDays: { id: string; label: string; date: string; sessions: Session[] }[] = [
  {
    id: "lun",
    label: "Lun. 12",
    date: "Lundi 12 octobre",
    sessions: [
      {
        start: "08:30",
        end: "10:00",
        title: "Bases de données",
        detail: "TP · Leïla Mansour · Salle B204",
      },
      {
        start: "10:15",
        end: "11:45",
        title: "Développement web",
        detail: "TD · Hatem Gharbi · Salle B108",
      },
      {
        start: "14:00",
        end: "15:30",
        title: "Anglais technique",
        detail: "Cours · Salma Khelifi · Salle A102",
      },
    ],
  },
  { id: "mar", label: "Mar. 13", date: "Mardi 13 octobre", sessions: [] },
  { id: "mer", label: "Mer. 14", date: "Mercredi 14 octobre", sessions: [] },
  { id: "jeu", label: "Jeu. 15", date: "Jeudi 15 octobre", sessions: [] },
  { id: "ven", label: "Ven. 16", date: "Vendredi 16 octobre", sessions: [] },
];

export const studentDays = weekDays.map((day) => ({
  label: day.label,
  sessions: day.sessions,
}));
