"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { Icon } from "@/components/portal/Icon";
import { searchStudentCatalog } from "@/lib/student";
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
  children: React.ReactNode;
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
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const results = useMemo(() => searchStudentCatalog(query).slice(0, 8), [query]);

  return (
    <div className="min-h-screen bg-[#f3f5fa] text-[#202d46]">
      <header className="border-b border-[#e5e9f1] bg-white">
        <div className="flex items-center gap-4 px-4 py-4 xl:gap-9 xl:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <span className="flex size-[34px] items-center justify-center rounded-lg bg-[#4a55d4]">
              <Icon name="graduation-cap" width={23} height={23} alt="" />
            </span>
            <span className="text-[20px] font-bold text-[#152449]">ISET Space</span>
          </Link>

          <div className="relative hidden min-w-0 flex-1 md:block">
            <SearchField
              query={query}
              onChange={setQuery}
              results={results}
              showShortcut
            />
          </div>

          <div className="ml-auto flex items-center gap-4 xl:gap-9">
            <p className="flex items-center gap-1.5 text-[12px]">
              <Icon name="sun" width={19} height={19} alt="" />
              <span className="font-semibold">24°</span>
              <span className="hidden text-[#738099] xl:inline">Radès</span>
            </p>
            <span className="relative flex h-[30px] w-7 items-center justify-center" title="Notifications — connexion au serveur requise">
              <Icon name="bell" width={20} height={20} alt="Notifications" />
              <span className="absolute top-[3px] left-[19px] size-1.5 rounded-full bg-[#4a55d4]" />
            </span>
            <span className="flex size-9 items-center justify-center rounded-full bg-[#eef0ff] text-[12px] font-bold text-[#4a55d4]">
              {account.initials}
            </span>
            <p className="hidden leading-[1.5] xl:block">
              <span className="block text-[12px] font-semibold">{account.name}</span>
              <span className="block text-[11px] text-[#738099]">{account.role}</span>
            </p>
          </div>
        </div>
        <div className="px-4 pb-4 md:hidden">
          <SearchField query={query} onChange={setQuery} results={results} />
        </div>
      </header>

      <div className="flex items-stretch">
        <aside className="hidden w-[232px] shrink-0 flex-col gap-5 self-stretch bg-[#152449] px-4 pt-7 pb-6 xl:flex">
          <SidebarBody
            account={account}
            nav={nav}
            help={help}
            pathname={pathname}
            onNavigate={() => setMenuOpen(false)}
          />
        </aside>

        <aside className="hidden w-[72px] shrink-0 flex-col items-center gap-5 self-stretch bg-[#152449] px-3 pt-7 pb-6 md:flex xl:hidden">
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
                  className={`flex h-11 items-center justify-center rounded-lg ${active ? "bg-[#4a55d4]" : ""}`}
                >
                  <Icon name={item.icon} width={19} height={19} alt="" />
                </Link>
              );
            })}
          </nav>
          <div className="h-px w-12 bg-white/10" />
          <Link
            href="/profil"
            title="Mon profil"
            className="flex h-[45px] w-12 items-center justify-center rounded-lg"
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
              className="flex size-[19px] items-center justify-center"
              aria-expanded={menuOpen}
              aria-label="Ouvrir le menu"
              onClick={() => setMenuOpen(true)}
            >
              <Icon name="menu" width={19} height={19} alt="" />
            </button>
          </div>
          {children}
        </div>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-20 flex border-t border-[#e5e9f1] bg-white px-3 py-3.5 md:hidden"
        aria-label="Navigation mobile"
      >
        <MobileTab href="/" label="Accueil" icon="nav-home" active={pathname === "/"} />
        <MobileTab href="/#planning" label="Planning" icon="nav-planning" active={false} />
        <MobileTab href="/#services" label="Services" icon="nav-services" active={false} />
        <MobileTab href="/profil" label="Profil" icon="nav-profile" active={pathname === "/profil"} />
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
  pathname,
  onNavigate,
}: {
  account: Account;
  nav: NavItem[];
  help: HelpCard;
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
            className={`flex items-center gap-[11px] rounded-lg p-3 text-[12px] font-semibold ${
              isCurrent(pathname, overview.href)
                ? "bg-[#4a55d4] text-white"
                : "text-[#b8c3df]"
            }`}
          >
            <Icon name={overview.icon} width={19} height={19} alt="" />
            {overview.label}
          </Link>
        ) : null}
        <ul>
          {rest.map((item) => (
            <li key={item.label}>
              <Link
                href={item.href}
                onClick={onNavigate}
                className="flex h-11 items-center gap-[11px] px-3 text-[12px] text-[#b8c3df]"
              >
                <Icon name={item.icon} width={19} height={19} alt="" />
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div className="h-px w-full bg-white/10" />
      <Link
        href="/profil"
        onClick={onNavigate}
        className="flex items-center gap-[11px] rounded-lg p-3 text-[12px] text-[#b8c3df]"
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
    <Link href={href} className="flex flex-1 flex-col items-center gap-[5px]">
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
  showShortcut = false,
}: {
  query: string;
  onChange: (value: string) => void;
  results: { label: string; href: string; group: string }[];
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
          className="min-w-0 flex-1 bg-transparent text-[12px] text-[#202d46] outline-none placeholder:text-[#738099]"
        />
        {showShortcut ? (
          <span className="hidden text-[11px] text-[#738099] xl:inline">⌘ K</span>
        ) : null}
      </label>
      {query.trim() ? (
        <ul className="absolute top-12 z-20 w-full overflow-hidden rounded-lg border border-[#e5e9f1] bg-white shadow-sm">
          {results.length === 0 ? (
            <li className="px-3 py-2.5 text-[12px] text-[#738099]">
              Aucun service ne correspond. La recherche globale nécessite le serveur.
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
