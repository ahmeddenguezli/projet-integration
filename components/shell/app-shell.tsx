"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { isNavActive, profileNav, studentNav, type NavItem } from "@/lib/navigation";
import { student } from "@/lib/student";

function NavLinks({
  items,
  onNavigate,
  labeled,
}: {
  items: NavItem[];
  onNavigate?: () => void;
  labeled: boolean;
}) {
  const pathname = usePathname();

  return (
    <nav className="flex w-full flex-col gap-4" aria-label="Espace étudiant">
      {items.map((item) => {
        const active = isNavActive(pathname, item.href);
        if (!labeled) {
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={`flex size-12 items-center justify-center rounded-lg ${
                active ? "bg-brand" : ""
              }`}
            >
              <Icon name={item.icon} size={19} />
            </Link>
          );
        }

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
            className={`flex items-center gap-[11px] rounded-lg px-3 text-xs leading-[1.45] ${
              active
                ? "bg-brand py-3 font-semibold text-white"
                : "h-11 font-normal text-sidebar"
            }`}
          >
            <Icon name={item.icon} size={19} />
            <span className="min-w-0 flex-1">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const profileActive = pathname === profileNav.href;

  return (
    <>
      <div className="w-full text-[11px] leading-[1.7] text-sidebar">
        <p>MON ESPACE</p>
        <p className="text-[15px] font-semibold text-white">{student.role}</p>
        <p>{student.campus}</p>
      </div>
      <NavLinks items={studentNav} onNavigate={onNavigate} labeled />
      <div className="h-px w-full bg-white/10" />
      <Link
        href={profileNav.href}
        onClick={onNavigate}
        aria-current={profileActive ? "page" : undefined}
        className={`flex w-full items-center gap-[11px] rounded-lg p-3 text-xs leading-[1.45] ${
          profileActive ? "bg-brand font-semibold text-white" : "text-sidebar"
        }`}
      >
        <Icon name={profileNav.icon} size={19} />
        <span className="min-w-0 flex-1">{profileNav.label}</span>
      </Link>
      <div className="w-full rounded-xl bg-white/4 p-4 text-[11px] leading-[1.8] text-sidebar">
        <p className="font-semibold text-white">Besoin d’aide ?</p>
        <p>Le service de scolarité vous accompagne.</p>
        <Link href="/services/support" onClick={onNavigate} className="text-white">
          Contacter le support →
        </Link>
      </div>
    </>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");

  return (
    <div className="flex min-h-full flex-col bg-canvas">
      <header className="border-b border-line bg-white px-4 py-4 md:px-6">
        <div className="flex items-center gap-3 xl:gap-9">
          <Link href="/" className="flex w-[154px] shrink-0 items-center gap-2.5 xl:w-[208px]">
            <span className="flex size-[34px] items-center justify-center rounded-lg bg-brand">
              <Icon name="graduation-cap" size={23} />
            </span>
            <span className="text-xl font-bold text-navy">ISET Space</span>
          </Link>
          <form
            className="hidden min-w-0 flex-1 md:block"
            role="search"
            onSubmit={(event) => event.preventDefault()}
          >
            <SearchField query={query} onQuery={setQuery} showShortcut />
          </form>
          <div className="ml-auto flex items-center gap-1.5 md:gap-3">
            <div className="flex items-center gap-1.5">
              <Icon name="sun" size={19} />
              <span className="text-xs font-semibold text-ink">{student.weather.temperature}</span>
              <span className="hidden text-xs text-muted sm:inline">{student.weather.place}</span>
            </div>
            <button
              type="button"
              className="relative flex h-[30px] w-7 items-center justify-center"
              aria-label="Notifications. Le centre de notifications nécessite une intégration MySQL."
            >
              <Icon name="bell" size={20} />
              <span className="absolute top-[3px] left-[19px] size-1.5 rounded-full bg-brand" />
            </button>
            <span className="flex size-9 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand">
              {student.initials}
            </span>
            <span className="hidden leading-[1.5] xl:block">
              <span className="block text-xs font-semibold text-ink">{student.name}</span>
              <span className="block text-[11px] text-muted">{student.role}</span>
            </span>
          </div>
        </div>
        <form className="mt-3.5 md:hidden" role="search" onSubmit={(event) => event.preventDefault()}>
          <SearchField query={query} onQuery={setQuery} showShortcut={false} />
        </form>
        {query.trim().length > 0 ? <SearchNotice /> : null}
      </header>

      <div className="flex flex-1 items-stretch">
        <aside className="hidden w-[232px] shrink-0 flex-col gap-5 self-stretch bg-navy px-4 pt-7 pb-6 xl:flex">
          <SidebarBody />
        </aside>
        <aside className="hidden w-[72px] shrink-0 flex-col items-center gap-4 self-stretch bg-navy px-3 pt-7 md:flex xl:hidden">
          <span className="flex size-9 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand">
            {student.initials}
          </span>
          <NavLinks items={studentNav.filter((item) => item.rail)} labeled={false} />
          <div className="h-px w-12 bg-white/10" />
          <Link
            href={profileNav.href}
            aria-label={profileNav.label}
            title={profileNav.label}
            className="flex size-12 items-center justify-center rounded-lg"
          >
            <Icon name={profileNav.icon} size={19} />
          </Link>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col gap-6 p-4 md:p-6 xl:p-8">
          <div className="flex items-center justify-between xl:hidden">
            <span className="rounded-md bg-brand-soft px-2 py-1 text-[11px] font-semibold leading-[1.45] text-brand">
              {student.role}
            </span>
            <Link href="/services" className="text-xs font-semibold text-brand">
              Tous les services
            </Link>
            <button
              type="button"
              aria-label="Ouvrir le menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
              className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#d9ddff] bg-[#eef0ff] shadow-sm transition-all hover:scale-105 hover:border-[#4a55d4] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4a55d4]"
            >
              <Icon name="menu" size={22} />
            </button>
          </div>
          {children}
        </div>
      </div>

      {menuOpen ? (
        <div className="fixed inset-0 z-40 xl:hidden">
          <button
            type="button"
            aria-label="Fermer le menu"
            className="absolute inset-0 bg-navy/40"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-[280px] flex-col gap-5 overflow-y-auto bg-navy px-4 pt-7 pb-6">
            <SidebarBody onNavigate={() => setMenuOpen(false)} />
          </aside>
        </div>
      ) : null}
    </div>
  );
}

function SearchField({
  query,
  onQuery,
  showShortcut,
}: {
  query: string;
  onQuery: (value: string) => void;
  showShortcut: boolean;
}) {
  return (
    <label className="flex h-10 items-center gap-2.5 rounded-lg border border-line bg-surface px-3">
      <Icon name="search" size={18} />
      <input
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        placeholder="Rechercher un cours, un document, un service…"
        className="min-w-0 flex-1 bg-transparent text-xs leading-[1.45] text-ink outline-none placeholder:text-muted"
      />
      {showShortcut ? (
        <span className="hidden text-[11px] text-muted xl:inline">⌘ K</span>
      ) : null}
    </label>
  );
}

function SearchNotice() {
  return (
    <p className="mt-2 text-[11px] leading-[1.45] text-muted">
      La recherche nécessite une intégration MySQL. Aucun résultat n’est simulé.
    </p>
  );
}
