export type NavItem = {
  href: string;
  label: string;
  icon: string;
  rail?: boolean;
};

export const studentNav: NavItem[] = [
  { href: "/", label: "Vue d’ensemble", icon: "layout-dashboard", rail: true },
  { href: "/#emploi", label: "Emploi du temps", icon: "calendar-days", rail: true },
  { href: "/#cours", label: "Mes cours", icon: "book-open", rail: true },
  { href: "/#resultats", label: "Notes et résultats", icon: "chart", rail: true },
  { href: "/#absences", label: "Absences", icon: "user-check", rail: true },
  { href: "/#stage", label: "Stages et carrière", icon: "briefcase", rail: true },
  { href: "/#documents", label: "Documents", icon: "files" },
  { href: "/#demandes", label: "Mes demandes", icon: "clipboard-list" },
  { href: "/services/messagerie", label: "Messagerie", icon: "message-square" },
  { href: "/#services", label: "Tous les services", icon: "grid" },
];

export const profileNav = {
  href: "/profil",
  label: "Mon profil",
  icon: "circle-user",
};

export function isNavActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href;
}
