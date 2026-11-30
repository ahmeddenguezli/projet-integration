"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/portal/Icon";
import type {
  Account,
  HelpCard,
  NavItem,
  PortalContext,
} from "@/lib/portal";

type AppShellProps = {
  account: Account;
  nav: NavItem[];
  rail: NavItem[];
  help: HelpCard;
  context: PortalContext;
  profileHref?: string;
  children: React.ReactNode;
};

type NotificationRecord = {
  id: string;
  title: string;
  detail: string;
  date: string;
  status: string;
  href?: string;
};

function isCurrent(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href;
}

export function AppShell({
  account,
  nav,
  rail,
  help,
  context,
  profileHref = "/profil",
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const headerMenusRef = useRef<HTMLDivElement>(null);
  const notificationsLoaded = useRef(false);
  const [searchResult, setSearchResult] = useState<{
    query: string;
    records: { label: string; href: string; group: string }[];
  } | null>(null);
  const results = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("fr");
    if (!term) return [];
    const navigationResults = nav
      .filter((item) => item.label.toLocaleLowerCase("fr").includes(term))
      .map((item) => ({ label: item.label, href: item.href, group: "Navigation" }));
    const uniqueResults = new Map<string, { label: string; href: string; group: string }>();
    const databaseResults = searchResult?.query === query.trim() ? searchResult.records : [];
    for (const result of [...navigationResults, ...databaseResults]) {
      uniqueResults.set(`${result.href}:${result.label}`, result);
    }
    return [...uniqueResults.values()].slice(0, 8);
  }, [nav, query, searchResult]);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !headerMenusRef.current?.contains(event.target)) {
        setNotificationsOpen(false);
        setAccountMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNotificationsOpen(false);
        setAccountMenuOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const announcementsHref =
    nav.find((item) => /annonce/i.test(item.label))?.href ?? context.linkHref;
  const homeHref = nav[0]?.href ?? "/";
  const planningHref =
    nav.find((item) => /planning|emploi du temps|calendrier académique/i.test(item.label))?.href ??
    "/emploi-du-temps";
  const hasUnreadNotifications = notifications.some((item) => item.status === "Non lu");

  function handleSearchChange(value: string) {
    setQuery(value);
    setSearchError("");
    const term = value.trim();
    if (term.length < 2) {
      setSearchResult(null);
      setSearchLoading(false);
    } else {
      setSearchLoading(true);
    }
  }

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/portal/search?q=${encodeURIComponent(term)}`, {
        cache: "no-store",
        signal: controller.signal,
      })
        .then(async (response) => {
          const result = (await response.json()) as {
            records?: { label: string; href: string; group: string }[];
            error?: string;
          };
          if (!response.ok) throw new Error(result.error ?? "Impossible d’effectuer la recherche.");
          setSearchResult({ query: term, records: result.records ?? [] });
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setSearchResult({ query: term, records: [] });
          setSearchError(error instanceof Error ? error.message : "Impossible d’effectuer la recherche.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearchLoading(false);
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    if (!notificationsOpen && notificationsLoaded.current) return;
    let active = true;

    fetch("/api/portal/notifications", { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as { records?: NotificationRecord[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Impossible de charger les notifications.");
        if (active) setNotifications(result.records ?? []);
      })
      .catch(() => {
        if (active) setNotificationsError("Les notifications ne sont pas disponibles.");
      })
      .finally(() => {
        if (active) {
          setNotificationsLoading(false);
          notificationsLoaded.current = true;
        }
      });

    return () => {
      active = false;
    };
  }, [notificationsOpen]);

  async function markNotificationRead(notification: NotificationRecord) {
    if (notification.status !== "Non lu") return;
    try {
      const response = await fetch("/api/portal/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: notification.id }),
      });
      if (!response.ok) throw new Error("Échec de mise à jour.");
      setNotifications((current) =>
        current.map((item) => item.id === notification.id ? { ...item, status: "Lu" } : item),
      );
    } catch {
      setNotificationsError("Impossible de marquer cette notification comme lue.");
    }
  }

  async function logout() {
    setLogoutError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        setLogoutError("La déconnexion n’a pas abouti. Réessayez.");
        return;
      }
    } catch {
      setLogoutError("La déconnexion n’a pas abouti. Réessayez.");
      return;
    }
    router.replace("/connexion");
    router.refresh();
  }

  const servicesActive =
    pathname !== homeHref && pathname !== planningHref && pathname !== profileHref;

  return (
    <div className="flex min-h-screen flex-col bg-[#f3f5fa] text-[#202d46]">
      <header className="border-b border-[#e5e9f1] bg-white">
        <div className="flex items-center gap-2 px-3 py-3.5 sm:gap-4 sm:px-4 sm:py-4 xl:gap-9 xl:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <span className="flex size-[34px] items-center justify-center rounded-lg bg-[#4a55d4]">
              <Icon name="graduation-cap" width={23} height={23} alt="" />
            </span>
            <span className="text-[18px] font-bold text-[#152449] sm:text-[20px]">ISET Space</span>
          </Link>

          <div className="relative hidden min-w-0 flex-1 md:block">
            <SearchField
              query={query}
              onChange={handleSearchChange}
              results={results}
              loading={searchLoading}
              error={searchError}
              showShortcut
            />
          </div>

          <div ref={headerMenusRef} className="relative ml-auto flex items-center gap-2 sm:gap-4 xl:gap-9">
            <div className="relative">
              <button
                type="button"
                aria-label="Ouvrir les notifications"
                aria-expanded={notificationsOpen}
                aria-controls="notifications-menu"
                onClick={() => {
                  if (!notificationsOpen) {
                    setNotificationsLoading(true);
                    setNotificationsError("");
                  }
                  setNotificationsOpen((open) => !open);
                  setAccountMenuOpen(false);
                }}
                className={`relative flex size-9 items-center justify-center rounded-lg transition-colors hover:bg-[#f3f5fa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4a55d4] ${notificationsOpen ? "bg-[#eef0ff]" : ""}`}
              >
                <Icon name="bell" width={20} height={20} alt="" />
                {hasUnreadNotifications ? <span className="absolute right-[7px] top-[7px] size-1.5 rounded-full bg-[#4a55d4]" /> : null}
              </button>
              {notificationsOpen ? (
                <section
                  id="notifications-menu"
                  aria-label="Notifications"
                  className="absolute right-0 top-[calc(100%+12px)] z-40 w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-[#e5e9f1] bg-white shadow-xl"
                >
                  <div className="flex items-center justify-between border-b border-[#e5e9f1] px-4 py-3">
                    <div>
                      <h2 className="text-[13px] font-semibold">Notifications</h2>
                      <p className="mt-0.5 text-[10px] text-[#738099]">Informations récentes du campus</p>
                    </div>
                    <button
                      type="button"
                      aria-label="Fermer les notifications"
                      onClick={() => setNotificationsOpen(false)}
                      className="rounded-md px-2 py-1 text-[18px] leading-none text-[#738099] hover:bg-[#f3f5fa]"
                    >
                      ×
                    </button>
                  </div>
                  {notificationsLoading ? (
                    <p className="px-4 py-6 text-[12px] text-[#738099]">Chargement…</p>
                  ) : notificationsError ? (
                    <p role="alert" className="px-4 py-6 text-[12px] text-[#a33c36]">{notificationsError}</p>
                  ) : notifications.length ? (
                    <ul className="max-h-80 divide-y divide-[#e5e9f1] overflow-y-auto">
                      {notifications.map((notification) => (
                        <li key={notification.id}>
                          <Link
                            href={notification.href ?? announcementsHref}
                            onClick={() => {
                              void markNotificationRead(notification);
                              setNotificationsOpen(false);
                            }}
                            className="block px-4 py-3 transition-colors hover:bg-[#f8f9fc]"
                          >
                            <span className="block text-[12px] font-semibold">{notification.title}</span>
                            <span className="mt-1 block text-[10px] leading-[1.6] text-[#738099]">{notification.detail}</span>
                            <span className="mt-1.5 block text-[10px] text-[#738099]">{notification.date}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="px-4 py-6 text-[12px] text-[#738099]">Aucune notification.</p>
                  )}
                </section>
              ) : null}
            </div>

            <div className="relative">
              <button
                type="button"
                aria-label={`Ouvrir les options du compte ${account.name}`}
                aria-expanded={accountMenuOpen}
                aria-controls="account-menu"
                onClick={() => {
                  setAccountMenuOpen((open) => !open);
                  setNotificationsOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg text-left transition-colors hover:bg-[#f8f9fc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4a55d4] sm:pr-2"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#eef0ff] text-[12px] font-bold text-[#4a55d4]">
                  {account.initials}
                </span>
                <span className="hidden leading-[1.5] xl:block">
                  <span className="block text-[12px] font-semibold">{account.name}</span>
                  <span className="block text-[11px] text-[#738099]">{account.role}</span>
                </span>
              </button>
              {accountMenuOpen ? (
                <section
                  id="account-menu"
                  aria-label="Options du compte"
                  className="absolute right-0 top-[calc(100%+12px)] z-40 w-64 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-[#e5e9f1] bg-white shadow-xl"
                >
                  <div className="border-b border-[#e5e9f1] px-4 py-3">
                    <p className="text-[12px] font-semibold">{account.name}</p>
                    <p className="mt-0.5 text-[10px] text-[#738099]">{account.role} · {account.campus}</p>
                  </div>
                  <Link
                    href={profileHref}
                    onClick={() => setAccountMenuOpen(false)}
                    className="block px-4 py-3 text-[12px] font-semibold transition-colors hover:bg-[#f8f9fc] hover:text-[#4a55d4]"
                  >
                    Mon profil
                  </Link>
                  {logoutError ? <p role="alert" className="px-4 py-2 text-[11px] text-[#a33c36]">{logoutError}</p> : null}
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="w-full border-t border-[#e5e9f1] px-4 py-3 text-left text-[12px] font-semibold text-[#a33c36] transition-colors hover:bg-[#fff5f4]"
                  >
                    Se déconnecter
                  </button>
                </section>
              ) : null}
            </div>
          </div>
        </div>
        <div className="px-3 pb-3.5 sm:px-4 md:hidden">
          <SearchField
            query={query}
            onChange={handleSearchChange}
            results={results}
            loading={searchLoading}
            error={searchError}
          />
        </div>
      </header>

      <div className="flex flex-1 items-stretch">
        <aside className="hidden w-[232px] shrink-0 flex-col gap-5 self-stretch overflow-y-auto bg-[#152449] px-4 pt-7 pb-6 xl:flex">
          <SidebarBody
            account={account}
            nav={nav}
            help={help}
            profileHref={profileHref}
            pathname={pathname}
            onNavigate={() => setMenuOpen(false)}
          />
        </aside>

        <aside className="hidden w-[72px] shrink-0 flex-col items-center gap-5 self-stretch overflow-y-auto bg-[#152449] px-3 pt-7 pb-6 md:flex xl:hidden">
          <span className="flex size-9 items-center justify-center rounded-full bg-[#eef0ff] text-[12px] font-bold text-[#4a55d4]">
            {account.initials}
          </span>
          <nav className="flex w-12 flex-col" aria-label="Accès rapide">
            {rail.map((item) => {
              const active = isCurrent(pathname, item.href);
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  title={item.label}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-11 items-center justify-center rounded-lg transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white ${active ? "bg-[#4a55d4] hover:bg-[#434ec7]" : ""}`}
                >
                  <Icon name={item.icon} width={19} height={19} alt="" />
                </Link>
              );
            })}
          </nav>
          <div className="h-px w-12 bg-white/10" />
          <Link
            href={profileHref}
            title="Mon profil"
            aria-current={pathname === profileHref ? "page" : undefined}
            className={`flex h-[45px] w-12 items-center justify-center rounded-lg transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white ${pathname === profileHref ? "bg-[#4a55d4]" : ""}`}
          >
            <Icon name="user" width={19} height={19} alt="" />
          </Link>
        </aside>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between px-4 pt-4 md:px-6 xl:hidden">
            <span className="rounded-md bg-[#eef0ff] px-2 py-1 text-[11px] font-semibold text-[#4a55d4]">
              {context.badge}
            </span>
            <Link href={context.linkHref} className="text-[12px] font-semibold text-[#4a55d4]">
              {context.linkLabel}
            </Link>
            <button
              type="button"
              className={`flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#d9ddff] bg-[#eef0ff] shadow-sm transition-all hover:scale-105 hover:border-[#4a55d4] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4a55d4] ${
                menuOpen ? "border-[#4a55d4] bg-white ring-2 ring-[#4a55d4]/20" : ""
              }`}
              aria-expanded={menuOpen}
              aria-label="Ouvrir le menu"
              onClick={() => setMenuOpen(true)}
            >
              <Icon name="menu" width={22} height={22} alt="" />
            </button>
          </div>
          {children}
        </div>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-20 flex border-t border-[#e5e9f1] bg-white px-3 py-3.5 md:hidden"
        aria-label="Navigation mobile"
      >
        <MobileTab href={homeHref} label="Accueil" icon="nav-home" active={pathname === homeHref} />
        <MobileTab href={planningHref} label="Planning" icon="nav-planning" active={pathname === planningHref} />
        <MobileTab href={context.linkHref} label="Services" icon="nav-services" active={servicesActive} />
        <MobileTab href={profileHref} label="Profil" icon="nav-profile" active={pathname === profileHref} />
      </nav>

      {menuOpen ? (
        <div className="fixed inset-0 z-30 xl:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-[#152449]/40"
            aria-label="Fermer le menu"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-[232px] flex-col gap-5 overflow-y-auto bg-[#152449] px-4 pt-7 pb-6">
            <SidebarBody
              account={account}
              nav={nav}
              help={help}
              profileHref={profileHref}
              pathname={pathname}
              onNavigate={() => setMenuOpen(false)}
            />
          </aside>
        </div>
      ) : null}
    </div>
  );
}

function SidebarBody({
  account,
  nav,
  help,
  profileHref,
  pathname,
  onNavigate,
}: {
  account: Account;
  nav: NavItem[];
  help: HelpCard;
  profileHref: string;
  pathname: string;
  onNavigate: () => void;
}) {
  const [overview, ...rest] = nav;
  return (
    <>
      <p className="leading-[1.7] text-[#b8c3df]">
        <span className="block text-[11px]">{account.spaceEyebrow}</span>
        <span className="block text-[15px] font-semibold text-white">{account.role}</span>
        <span className="block text-[11px]">{account.campus}</span>
      </p>
      <div className="flex flex-col gap-4">
        {overview ? (
          <Link
            href={overview.href}
            onClick={onNavigate}
            aria-current={isCurrent(pathname, overview.href) ? "page" : undefined}
            className={`flex items-center gap-[11px] rounded-lg p-3 text-[12px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
              isCurrent(pathname, overview.href)
                ? "bg-[#4a55d4] text-white hover:bg-[#434ec7]"
                : "text-[#b8c3df] hover:bg-white/10 hover:text-white"
            }`}
          >
            <Icon name={overview.icon} width={19} height={19} alt="" />
            {overview.label}
          </Link>
        ) : null}
        <ul>
          {rest.map((item) => {
            const active = isCurrent(pathname, item.href);
            return (
              <li key={item.label}>
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={`flex h-11 items-center gap-[11px] rounded-lg px-3 text-[12px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  active
                    ? "bg-[#4a55d4] font-semibold text-white hover:bg-[#434ec7]"
                    : "text-[#b8c3df] hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon name={item.icon} width={19} height={19} alt="" />
                {item.label}
              </Link>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="h-px w-full bg-white/10" />
      <Link
        href={profileHref}
        onClick={onNavigate}
        className={`flex items-center gap-[11px] rounded-lg p-3 text-[12px] ${
          pathname === profileHref
            ? "bg-[#4a55d4] font-semibold text-white hover:bg-[#434ec7]"
            : "text-[#b8c3df] transition-colors hover:bg-white/10 hover:text-white"
        }`}
        aria-current={pathname === profileHref ? "page" : undefined}
      >
        <Icon name="user" width={19} height={19} alt="" />
        Mon profil
      </Link>
      <div id="aide" className="rounded-xl bg-white/4 p-4 text-[11px] leading-[1.8] text-[#b8c3df]">
        <p className="font-semibold text-white">{help.title}</p>
        <p>{help.body}</p>
        <p className="text-white">{help.action}</p>
      </div>
    </>
  );
}

function MobileTab({
  href,
  label,
  icon,
  active,
}: {
  href: string;
  label: string;
  icon: "nav-home" | "nav-planning" | "nav-services" | "nav-profile";
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex flex-1 flex-col items-center gap-[5px] rounded-lg py-1 transition-colors hover:bg-[#f3f5fa] ${active ? "bg-[#eef0ff] text-[#4a55d4]" : "text-[#738099]"}`}
    >
      <Icon name={icon} width={21} height={21} alt="" />
      <span className={`text-[10px] font-semibold ${active ? "text-[#4a55d4]" : "text-[#738099]"}`}>
        {label}
      </span>
    </Link>
  );
}

function SearchField({
  query,
  onChange,
  results,
  loading,
  error,
  showShortcut = false,
}: {
  query: string;
  onChange: (value: string) => void;
  results: { label: string; href: string; group: string }[];
  loading: boolean;
  error: string;
  showShortcut?: boolean;
}) {
  return (
    <div className="relative">
      <label className="flex h-10 items-center gap-2.5 rounded-lg border border-[#e5e9f1] bg-[#f8f9fc] px-3">
        <Icon name="search" width={18} height={18} alt="" />
        <input
          value={query}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Rechercher un cours, un document, un service…"
          aria-label="Rechercher un cours, un document ou un service"
          className="min-w-0 flex-1 bg-transparent text-[12px] text-[#202d46] outline-none placeholder:text-[#738099]"
        />
        {showShortcut ? (
          <span className="hidden text-[11px] text-[#738099] xl:inline">⌘ K</span>
        ) : null}
      </label>
      {query.trim() ? (
        <ul className="absolute top-12 z-20 w-full overflow-hidden rounded-lg border border-[#e5e9f1] bg-white shadow-sm" aria-live="polite">
          {error ? (
            <li role="alert" className="px-3 py-2.5 text-[12px] text-[#a33c36]">{error}</li>
          ) : loading ? (
            <li role="status" className="px-3 py-2.5 text-[12px] text-[#738099]">Recherche en cours…</li>
          ) : results.length === 0 ? (
            <li className="px-3 py-2.5 text-[12px] text-[#738099]">
              Aucun résultat ne correspond à votre recherche.
            </li>
          ) : (
            results.map((result) => (
              <li key={`${result.group}-${result.label}`}>
                <Link
                  href={result.href}
                  className="block px-3 py-2.5 text-[12px] hover:bg-[#f8f9fc]"
                  onClick={() => onChange("")}
                >
                  <span className="font-semibold">{result.label}</span>
                  <span className="text-[#738099]"> · {result.group}</span>
                </Link>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
