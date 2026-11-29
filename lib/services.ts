export type ServiceLink = {
  slug: string;
  label: string;
};

export type ServiceGroup = {
  title: string;
  icon: string;
  links: ServiceLink[];
};

export const serviceGroups: ServiceGroup[] = [
  {
    title: "Études et pédagogie",
    icon: "graduation-cap-indigo",
    links: [
      { slug: "emploi-du-temps", label: "Emploi du temps" },
      { slug: "calendrier-academique", label: "Calendrier académique" },
      { slug: "calendrier-des-examens", label: "Calendrier des examens" },
      { slug: "avis-de-controle", label: "Avis de contrôle" },
      { slug: "notes-et-resultats", label: "Notes et résultats" },
      { slug: "absences", label: "Absences" },
      { slug: "rattrapages", label: "Rattrapages" },
      { slug: "supports-de-cours", label: "Supports de cours" },
      { slug: "plans-detudes", label: "Plans d’études" },
      { slug: "options", label: "Options" },
    ],
  },
  {
    title: "Stages et avenir",
    icon: "briefcase-indigo",
    links: [
      { slug: "stages", label: "Stages" },
      { slug: "offres", label: "Offres de stage et d’emploi" },
      { slug: "entreprises", label: "Entreprises" },
      { slug: "cv", label: "Mon CV" },
      { slug: "orientation", label: "Orientation" },
      { slug: "temoignages", label: "Témoignages étudiants" },
    ],
  },
  {
    title: "Démarches et services",
    icon: "clipboard-indigo",
    links: [
      { slug: "mon-profil", label: "Mon profil" },
      { slug: "documents", label: "Documents" },
      { slug: "demandes", label: "Demandes en ligne" },
      { slug: "attestation", label: "Attestations de présence" },
      { slug: "reclamations", label: "Réclamations" },
      { slug: "ressources", label: "Ressources" },
      { slug: "reservations", label: "Réservations" },
    ],
  },
  {
    title: "Vie du campus",
    icon: "users",
    links: [
      { slug: "evenements", label: "Événements" },
      { slug: "annonces", label: "Annonces" },
      { slug: "messagerie", label: "Messagerie" },
      { slug: "discussions", label: "Discussions" },
      { slug: "sondages", label: "Sondages" },
      { slug: "bibliotheque", label: "Bibliothèque" },
      { slug: "clubs", label: "Clubs" },
    ],
  },
];

const serviceRoutes: Record<string, string> = {
  "emploi-du-temps": "/emploi-du-temps",
  "calendrier-academique": "/evenements",
  "calendrier-des-examens": "/examens",
  "avis-de-controle": "/examens",
  "notes-et-resultats": "/notes",
  absences: "/absences",
  rattrapages: "/examens",
  "supports-de-cours": "/cours",
  "plans-detudes": "/plans-etudes",
  options: "/plans-etudes",
  stages: "/stages",
  offres: "/offres",
  entreprises: "/offres",
  cv: "/stages",
  orientation: "/stages",
  temoignages: "/stages",
  "mon-profil": "/profil",
  documents: "/documents",
  demandes: "/demandes",
  attestation: "/demandes",
  reclamations: "/reclamations",
  ressources: "/documents",
  reservations: "/bibliotheque",
  evenements: "/evenements",
  annonces: "/annonces",
  messagerie: "/messagerie",
  discussions: "/messagerie",
  sondages: "/evenements",
  bibliotheque: "/bibliotheque",
  clubs: "/evenements",
};

const extraServices: ServiceLink[] = [
  { slug: "justificatif", label: "Dépôt d’un justificatif" },
  { slug: "aide", label: "Aide" },
  { slug: "confidentialite", label: "Confidentialité" },
  { slug: "support", label: "Support scolarité" },
];

const catalog = new Map<string, string>(
  [...serviceGroups.flatMap((group) => group.links), ...extraServices].map(
    (item) => [item.slug, item.label],
  ),
);

export function getServiceLabel(slug: string) {
  return catalog.get(slug);
}

export function getServiceHref(slug: string) {
  return serviceRoutes[slug] ?? "/services";
}
