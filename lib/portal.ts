export type IconName =
  | "graduation-cap"
  | "search"
  | "sun"
  | "bell"
  | "layout-dashboard"
  | "calendar-days"
  | "book-open"
  | "chart"
  | "user-check"
  | "briefcase"
  | "files"
  | "clipboard-list"
  | "message-square"
  | "grid"
  | "user"
  | "calendar-clock"
  | "arrow-right"
  | "trending-up"
  | "user-check-accent"
  | "upload"
  | "arrow-up-right"
  | "plus"
  | "plus-white"
  | "graduation-cap-navy"
  | "briefcase-navy"
  | "clipboard-navy"
  | "users"
  | "menu"
  | "nav-home"
  | "nav-planning"
  | "nav-services"
  | "nav-profile"
  | "megaphone-nav"
  | "building"
  | "check";

export type NavItem = {
  label: string;
  href: string;
  icon: IconName;
};

export type Account = {
  name: string;
  role: string;
  initials: string;
  campus: string;
  spaceEyebrow: string;
};

export type HelpCard = {
  title: string;
  body: string;
  action: string;
};

export type PortalContext = {
  badge: string;
  linkLabel: string;
  linkHref: string;
};

export type ServiceLink = {
  label: string;
  href: string;
};

export type ServiceGroup = {
  title: string;
  icon: IconName;
  links: ServiceLink[];
};
