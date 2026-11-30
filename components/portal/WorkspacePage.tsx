"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/portal/Icon";
import { DepartmentManagementPage, UserManagementPage } from "@/components/portal/UserManagementPage";
import {
  examTypesForRole,
  EXAM_TYPE_LABELS,
} from "@/lib/exam-permissions";
import type {
  WorkspaceDefinition,
  WorkspacePageDefinition,
  WorkspaceRecord,
} from "@/lib/workspaces";

const toneForStatus = (status: string) => {
  const value = status.toLocaleLowerCase("fr");
  if (/valid|accept|disponible|publié|effectué|actif|à jour|confirmé/.test(value)) {
    return "bg-[#eaf6f1] text-[#237b63]";
  }
  if (/prioritaire|justifier|manquant|à saisir|à faire|compléter|attente|proche/.test(value)) {
    return "bg-[#fff5e2] text-[#a36c16]";
  }
  return "bg-[#eef0ff] text-[#4a55d4]";
};

function PageHeading({ title, description }: { title: string; description: string }) {
  return (
    <header>
      <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#4a55d4]">
        ISET DE RADÈS
      </p>
      <h1 className="mt-[5px] text-[28px] font-bold leading-[1.35]">{title}</h1>
      <p className="mt-2 max-w-3xl text-[12px] leading-[1.7] text-[#738099]">{description}</p>
    </header>
  );
}

function pageAction(slug: string, role: WorkspaceDefinition["role"]) {
  if (slug === "profile") return "Modifier mes coordonnées";
  if (slug === "annonces" && role !== "student") return "Publier une annonce";
  if (slug === "messagerie") return "Nouveau message";
  if (slug === "etudiants" && role === "professor") return "Signaler un dossier étudiant";
  if (slug === "evenements" && role !== "director" && role !== "department") return "Proposer un événement";
  if (slug === "evenements" && role !== "student") return "Créer un événement";
  if (role === "student") {
    if (slug === "demandes") return "Nouvelle demande";
    if (slug === "reclamations") return "Nouvelle réclamation";
    if (slug === "documents") return "Demander un document";
    if (slug === "absences") return "Justifier une absence";
    if (slug === "stages") return "Nouvelle demande de stage";
    if (slug === "bibliotheque") return "Demander un prêt";
    return undefined;
  }
  if (role === "professor") {
    if (slug === "notes") return "Saisir une note";
    if (slug === "examens") return "Créer une évaluation";
    if (slug === "documents") return "Publier une ressource";
    if (slug === "absences") return "Enregistrer les présences";
    return undefined;
  }
  if ((role === "department" || role === "director") && slug === "notes") return "Valider une note";
  if ((role === "department" || role === "director") && slug === "applications") return "Traiter une candidature";
  if ((role === "department" || role === "director") && slug === "reclamations") return "Traiter une réclamation";
  if (role === "director" && slug === "salles") return "Ajouter une salle";
  if (slug === "gestion-academique") return "Publier une annonce";
  if (slug === "cours") return "Créer un cours";
  if (slug === "emploi-du-temps") return "Ajouter une séance";
  if (slug === "examens") return "Planifier un examen";
  if (slug === "equipe") return "Affecter un enseignant";
  if (slug === "inscriptions") return "Inscrire un étudiant";
  if (slug === "offres") return "Publier une offre";
  if (slug === "validations") return "Examiner une demande";
  if (slug === "departements" && role === "director") return "Créer un département";
  return undefined;
}

export function WorkspacePage({
  workspace,
  page,
}: {
  workspace: WorkspaceDefinition;
  page: WorkspacePageDefinition | null;
}) {
  if (!page) return <Dashboard workspace={workspace} />;
  if (page.slug === "utilisateurs") return <UserManagementPage workspace={workspace} />;
  if (page.slug === "departements" && workspace.role === "director") return <DepartmentManagementPage />;
  return <DataPage key={`${workspace.role}-${page.slug}`} workspace={workspace} page={page} />;
}

function Dashboard({ workspace }: { workspace: WorkspaceDefinition }) {
  const [selectedPriority, setSelectedPriority] = useState<{
    title: string;
    detail: string;
    href: string;
  } | null>(null);
  const [overview, setOverview] = useState<{
    stats: { label: string; value: string; note: string }[];
    priorities: { title: string; detail: string; href: string }[];
  } | null>(null);
  const [overviewError, setOverviewError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/portal/overview", { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as typeof overview & { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Impossible de charger votre tableau de bord.");
        if (active && result) setOverview(result);
      })
      .catch(() => {
        if (active) setOverviewError("Les indicateurs ne sont pas disponibles.");
      });

    return () => {
      active = false;
    };
  }, []);

  const priorities = overview?.priorities ?? [];

  return (
    <main className="flex flex-col gap-6 px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8 xl:p-8">
      <PageHeading
        title={`Bonjour ${workspace.account.name.split(" ")[0]} 👋`}
        description={`Votre espace ${workspace.account.role.toLocaleLowerCase("fr")}`}
      />

      <section className="flex flex-col gap-4 rounded-xl bg-[#152449] p-5 sm:flex-row sm:items-center">
        <span className="flex size-[42px] shrink-0 items-center justify-center rounded-lg bg-white/10">
          <Icon name="calendar-clock" width={24} height={24} alt="" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold text-[#b8c3df]">À NE PAS MANQUER</p>
          <p className="mt-[5px] text-[18px] font-semibold text-white">
            {priorities[0]?.title ?? "Aucune échéance prioritaire"}
          </p>
          <p className="mt-[5px] text-[12px] text-[#b8c3df]">{priorities[0]?.detail ?? "Les informations apparaîtront ici lorsqu’elles seront disponibles."}</p>
        </div>
        <Link
          href={priorities[0]?.href ?? workspace.context.linkHref}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-[#4a55d4] bg-[#4a55d4] px-3.5 py-2.5 text-[12px] font-semibold text-white sm:self-center"
        >
          <Icon name="arrow-right" width={16} height={16} alt="" />
          Accéder
        </Link>
      </section>

      <section className="grid grid-cols-2 gap-4 xl:grid-cols-4" aria-label="Synthèse">
        {(overview?.stats ?? []).map((stat) => (
          <article
            key={stat.label}
            className="min-h-[114px] rounded-xl border border-[#e5e9f1] bg-white p-[18px]"
          >
            <p className="text-[12px] leading-[1.6] font-medium text-[#738099]">{stat.label}</p>
            <p className="text-[28px] leading-[1.6] font-bold">{stat.value}</p>
            <p className="text-[11px] leading-[1.6] text-[#738099]">{stat.note}</p>
          </article>
        ))}
        {!overview && !overviewError ? (
          <div className="col-span-2 min-h-[114px] animate-pulse rounded-xl bg-white xl:col-span-4" aria-label="Chargement des indicateurs" />
        ) : null}
        {overviewError ? (
          <p role="alert" className="col-span-full rounded-lg bg-[#fff5f4] p-3 text-[12px] text-[#a33c36]">{overviewError}</p>
        ) : null}
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-xl border border-[#e5e9f1] bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-[16px] font-semibold">À traiter prochainement</h2>
            <span className="rounded-md bg-[#eef0ff] px-2 py-1 text-[11px] font-semibold text-[#4a55d4]">
              Cette semaine
            </span>
          </div>
          <ul className="divide-y divide-[#e5e9f1]">
            {priorities.map((priority, index) => (
              <li key={priority.title} className="flex items-start gap-3 py-4 first:pt-1 last:pb-1">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#eef0ff] text-[11px] font-bold text-[#4a55d4]">
                  0{index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={priority.href} className="text-[13px] font-semibold hover:text-[#4a55d4]">
                    {priority.title}
                  </Link>
                  <p className="mt-1 text-[11px] text-[#738099]">{priority.detail}</p>
                </div>
                <button
                  type="button"
                  aria-label={`Voir le détail : ${priority.title}`}
                  onClick={() => setSelectedPriority(priority)}
                  className="rounded-md px-2 py-1 text-[11px] font-semibold text-[#4a55d4] hover:bg-[#eef0ff]"
                >
                  Détail
                </button>
              </li>
            ))}
            {!priorities.length ? (
              <li className="py-4 text-[12px] text-[#738099]">Aucune action prioritaire enregistrée.</li>
            ) : null}
          </ul>
        </section>

        <section className="rounded-xl border border-[#e5e9f1] bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[16px] font-semibold">Accès rapides</h2>
            <span className="text-[11px] text-[#738099]">{workspace.nav.length - 1} rubriques</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {workspace.nav.slice(1, 7).map((navItem) => (
              <Link
                key={navItem.href}
                href={navItem.href}
                className="flex min-h-[74px] flex-col justify-between rounded-lg bg-[#f8f9fc] p-3 hover:bg-[#eef0ff]"
              >
                <Icon name={navItem.icon} width={19} height={19} alt="" />
                <span className="text-[11px] font-semibold">{navItem.label}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>

      {selectedPriority !== null ? (
        <Dialog
          title={selectedPriority.title}
          onClose={() => setSelectedPriority(null)}
        >
          <p className="text-[13px] leading-[1.7] text-[#738099]">
            {selectedPriority.detail}
          </p>
          <Link
            href={selectedPriority.href}
            onClick={() => setSelectedPriority(null)}
            className="mt-4 inline-flex rounded-lg bg-[#4a55d4] px-3.5 py-2.5 text-[12px] font-semibold text-white"
          >
            Ouvrir la rubrique
          </Link>
        </Dialog>
      ) : null}
    </main>
  );
}

function DataPage({
  workspace,
  page,
}: {
  workspace: WorkspaceDefinition;
  page: WorkspacePageDefinition;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("Tous");
  const [sortBy, setSortBy] = useState("title-asc");
  const [currentPage, setCurrentPage] = useState(1);
  const [records, setRecords] = useState<WorkspaceRecord[]>([]);
  const [profile, setProfile] = useState<{
    email: string;
    phone: string | null;
    address: string | null;
    department: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedRecord, setSelectedRecord] = useState<WorkspaceRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => {
    let active = true;

    fetch(`/api/portal/${page.slug}`, { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as {
          records?: WorkspaceRecord[];
          profile?: { email: string; phone: string | null; address: string | null; department: string };
          error?: string;
        };
        if (!response.ok) throw new Error(result.error ?? "Impossible de charger cette rubrique.");
        if (active) {
          setRecords(result.records ?? []);
          setProfile(result.profile ?? null);
        }
      })
      .catch(() => {
        if (active) setLoadError("Les données de cette rubrique ne sont pas disponibles.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page.slug, refreshKey]);

  const action = pageAction(page.slug, workspace.role);
  const filteredRecords = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("fr");
    const showAll = filter === "Tous";
    return records.filter((record) => {
      const matchesQuery =
        !term ||
        [record.title, record.detail, record.date, record.status, record.category]
          .join(" ")
          .toLocaleLowerCase("fr")
          .includes(term);
      const matchesFilter = showAll || record.status === filter || record.category === filter;
      return matchesQuery && matchesFilter;
    });
  }, [filter, records, query]);

  const filterOptions = useMemo(
    () => [
      "Tous",
      ...new Set(records.flatMap((record) => [record.status, record.category]).filter(Boolean)),
    ],
    [records],
  );
  const sortedRecords = useMemo(() => {
    const [field, direction] = sortBy.split("-");
    return [...filteredRecords].sort((first, second) => {
      const firstValue = field === "status" ? first.status : first.title;
      const secondValue = field === "status" ? second.status : second.title;
      const result = firstValue.localeCompare(secondValue, "fr", { sensitivity: "base", numeric: true });
      return direction === "desc" ? -result : result;
    });
  }, [filteredRecords, sortBy]);
  const pageSize = 10;
  const pageCount = Math.ceil(sortedRecords.length / pageSize);
  const visiblePage = Math.min(currentPage, Math.max(pageCount, 1));
  const visibleRecords = sortedRecords.slice((visiblePage - 1) * pageSize, visiblePage * pageSize);

  return (
    <main className="flex flex-col gap-6 px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8 xl:p-8">
      <PageHeading title={page.title} description={page.description} />
      {successMessage ? (
        <p role="status" className="rounded-lg border border-[#cce8dc] bg-[#eaf6f1] px-4 py-3 text-[11px] font-medium text-[#237b63]">
          {successMessage}
        </p>
      ) : null}

      {page.slug === "profile" ? <ProfileCard workspace={workspace} profile={profile} /> : null}

      <section className="overflow-hidden rounded-xl border border-[#e5e9f1] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#e5e9f1] p-4 md:flex-row md:items-center md:px-5">
          <label className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-[#e5e9f1] bg-[#f8f9fc] px-3">
            <Icon name="search" width={18} height={18} alt="" />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setCurrentPage(1);
              }}
              placeholder={page.searchPlaceholder}
              className="min-w-0 flex-1 bg-transparent text-[12px] outline-none placeholder:text-[#738099]"
              aria-label={page.searchPlaceholder}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor={`${page.slug}-filter`}>Filtrer les résultats</label>
            <select
              id={`${page.slug}-filter`}
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                setCurrentPage(1);
              }}
              className="h-10 min-w-[145px] rounded-lg border border-[#e5e9f1] bg-white px-3 text-[12px] text-[#202d46] outline-none focus:border-[#4a55d4]"
            >
              {filterOptions.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
            <label className="sr-only" htmlFor={`${page.slug}-sort`}>Trier les résultats</label>
            <select
              id={`${page.slug}-sort`}
              value={sortBy}
              onChange={(event) => {
                setSortBy(event.target.value);
                setCurrentPage(1);
              }}
              className="h-10 min-w-[130px] rounded-lg border border-[#e5e9f1] bg-white px-3 text-[12px] text-[#202d46] outline-none focus:border-[#4a55d4]"
            >
              <option value="title-asc">Titre · A à Z</option>
              <option value="title-desc">Titre · Z à A</option>
              <option value="status-asc">État · A à Z</option>
            </select>
            {action ? (
              <button
                type="button"
                onClick={() => {
                  setLoadError("");
                  setSuccessMessage("");
                  setFormOpen(true);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#4a55d4] px-3.5 text-[12px] font-semibold text-white hover:bg-[#3f49bd]"
              >
                <Icon name="plus-white" width={15} height={15} alt="" />
                <span>{action}</span>
              </button>
            ) : null}
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-[190px] items-center justify-center px-5 py-10 text-[12px] text-[#738099]" role="status">
            Chargement des données…
          </div>
        ) : loadError ? (
          <div className="flex min-h-[190px] flex-col items-center justify-center px-5 py-10 text-center">
            <p role="alert" className="text-[12px] text-[#a33c36]">{loadError}</p>
            <button type="button" onClick={() => { setLoadError(""); setLoading(true); setRefreshKey((value) => value + 1); }} className="mt-3 rounded-lg px-3 py-2 text-[11px] font-semibold text-[#4a55d4] hover:bg-[#eef0ff]">
              Réessayer
            </button>
          </div>
        ) : sortedRecords.length > 0 ? (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[620px] border-collapse text-left">
                <thead className="bg-[#f8f9fc]">
                  <tr>
                    {page.columns.map((column) => (
                      <th key={column} className="px-5 py-3 text-[10px] font-semibold uppercase tracking-wide text-[#738099]">
                        {column}
                      </th>
                    ))}
                    <th className="px-5 py-3 text-right text-[10px] font-semibold uppercase tracking-wide text-[#738099]">Détail</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRecords.map((record) => (
                    <tr key={record.id ?? `${record.title}-${record.date}`} className="border-t border-[#e5e9f1]">
                      <td className="px-5 py-4 align-top">
                        <p className="text-[12px] font-semibold">{record.title}</p>
                        <span className="mt-1 inline-flex rounded-md bg-[#f3f5fa] px-2 py-1 text-[10px] text-[#738099]">{record.category}</span>
                      </td>
                      <td className="px-5 py-4 text-[11px] leading-[1.7] text-[#738099]">{record.detail}</td>
                      <td className="px-5 py-4 text-[11px] leading-[1.7] text-[#738099]">
                        <span className="block">{record.date}</span>
                        <span className={`mt-1 inline-flex rounded-md px-2 py-1 text-[10px] font-semibold ${toneForStatus(record.status)}`}>
                          {record.status}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right align-middle">
                        {record.href ? (
                          <Link
                            href={record.href}
                            target={record.href.startsWith("http") ? "_blank" : undefined}
                            rel={record.href.startsWith("http") ? "noreferrer" : undefined}
                            className="rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-[#4a55d4] hover:bg-[#eef0ff]"
                          >
                            Ouvrir
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedRecord(record)}
                            className="rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-[#4a55d4] hover:bg-[#eef0ff]"
                          >
                            Consulter
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-[#e5e9f1] md:hidden">
              {visibleRecords.map((record) => (
                <li key={record.id ?? `${record.title}-${record.date}`} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-[13px] font-semibold">{record.title}</h2>
                    <span className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-semibold ${toneForStatus(record.status)}`}>
                      {record.status}
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] leading-[1.7] text-[#738099]">{record.detail}</p>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[#738099]">{record.date}</span>
                    {record.href ? (
                      <Link
                        href={record.href}
                        target={record.href.startsWith("http") ? "_blank" : undefined}
                        rel={record.href.startsWith("http") ? "noreferrer" : undefined}
                        className="rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-[#4a55d4] hover:bg-[#eef0ff]"
                      >
                        Ouvrir
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedRecord(record)}
                        className="rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-[#4a55d4] hover:bg-[#eef0ff]"
                      >
                        Consulter
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-3 border-t border-[#e5e9f1] px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[10px] text-[#738099]">
                {sortedRecords.length === 0 ? 0 : (visiblePage - 1) * pageSize + 1}–{Math.min(visiblePage * pageSize, sortedRecords.length)} sur {sortedRecords.length} résultat{sortedRecords.length === 1 ? "" : "s"} · Données synchronisées
              </p>
              {pageCount > 1 ? (
                <nav aria-label="Pagination des résultats" className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={visiblePage === 1}
                    onClick={() => setCurrentPage((value) => Math.max(1, value - 1))}
                    className="rounded-md border border-[#e5e9f1] px-2.5 py-1.5 text-[11px] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Précédent
                  </button>
                  <span aria-live="polite" className="text-[10px] text-[#738099]">
                    Page {visiblePage} sur {pageCount}
                  </span>
                  <button
                    type="button"
                    disabled={visiblePage === pageCount}
                    onClick={() => setCurrentPage((value) => Math.min(pageCount, value + 1))}
                    className="rounded-md border border-[#e5e9f1] px-2.5 py-1.5 text-[11px] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Suivant
                  </button>
                </nav>
              ) : null}
            </div>
          </>
        ) : (
          <div className="flex min-h-[190px] flex-col items-center justify-center px-5 py-10 text-center">
            <span className="flex size-11 items-center justify-center rounded-full bg-[#eef0ff]">
              <Icon name="search" width={20} height={20} alt="" />
            </span>
            <h2 className="mt-3 text-[14px] font-semibold">Aucun résultat</h2>
            <p className="mt-1 max-w-sm text-[11px] leading-[1.7] text-[#738099]">
              Aucun élément n’est disponible pour cette rubrique ou ne correspond à votre recherche.
            </p>
            <button
              type="button"
              onClick={() => { setQuery(""); setFilter("Tous"); setCurrentPage(1); }}
              className="mt-3 rounded-lg px-3 py-2 text-[11px] font-semibold text-[#4a55d4] hover:bg-[#eef0ff]"
            >
              Effacer les filtres
            </button>
          </div>
        )}
      </section>

      {selectedRecord ? (
        <Dialog title={selectedRecord.title} onClose={() => setSelectedRecord(null)}>
          <dl className="grid gap-3 text-[12px]">
            <div><dt className="text-[10px] font-semibold uppercase text-[#738099]">Détails</dt><dd className="mt-1">{selectedRecord.detail}</dd></div>
            <div><dt className="text-[10px] font-semibold uppercase text-[#738099]">Date</dt><dd className="mt-1">{selectedRecord.date}</dd></div>
            <div><dt className="text-[10px] font-semibold uppercase text-[#738099]">État</dt><dd className="mt-1">{selectedRecord.status}</dd></div>
          </dl>
          {page.slug === "evenements" &&
          (workspace.role === "department" || workspace.role === "director") &&
          selectedRecord.status === "PENDING" &&
          selectedRecord.id ? (
            <EventReviewActions
              eventId={selectedRecord.id}
              onUpdated={() => {
                setSelectedRecord(null);
                setSuccessMessage("La décision a été enregistrée.");
                setLoading(true);
                setRefreshKey((value) => value + 1);
              }}
            />
          ) : null}
          {page.slug === "offres" && workspace.role === "student" && selectedRecord.id ? (
            <OfferApplication
              offerId={selectedRecord.id}
              onApplied={() => {
                setSelectedRecord(null);
                setLoading(true);
                setRefreshKey((value) => value + 1);
              }}
            />
          ) : null}
        </Dialog>
      ) : null}
      {formOpen ? (
        <RequestDialog
          title={action ?? "Nouvelle demande"}
          resource={page.slug}
          role={workspace.role}
          accountName={workspace.account.name}
          records={records}
          profile={profile}
          onCreated={() => {
            setFormOpen(false);
            setSuccessMessage("L’opération a été enregistrée.");
            setLoading(true);
            setRefreshKey((value) => value + 1);
          }}
          onClose={() => setFormOpen(false)}
        />
      ) : null}
    </main>
  );
}

function EventReviewActions({
  eventId,
  onUpdated,
}: {
  eventId: string;
  onUpdated: () => void;
}) {
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function decide(status: "PUBLISHED" | "REJECTED") {
    setError("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/portal/evenements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: eventId, status }),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Impossible d’enregistrer la décision.");
      onUpdated();
    } catch (decisionError) {
      setError(decisionError instanceof Error ? decisionError.message : "Impossible d’enregistrer la décision.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-5 flex flex-wrap items-center gap-2">
      {error ? <p role="alert" className="w-full text-[11px] text-[#a33c36]">{error}</p> : null}
      <button
        type="button"
        disabled={submitting}
        onClick={() => void decide("PUBLISHED")}
        className="rounded-lg bg-[#4a55d4] px-3 py-2 text-[11px] font-semibold text-white disabled:opacity-50"
      >
        Publier
      </button>
      <button
        type="button"
        disabled={submitting}
        onClick={() => void decide("REJECTED")}
        className="rounded-lg border border-[#e5e9f1] px-3 py-2 text-[11px] font-semibold text-[#202d46] disabled:opacity-50"
      >
        Refuser
      </button>
    </div>
  );
}

function ProfileCard({
  workspace,
  profile,
}: {
  workspace: WorkspaceDefinition;
  profile: { email: string; phone: string | null; address: string | null; department: string } | null;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5 sm:flex-row sm:items-center">
      <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-[#eef0ff] text-[16px] font-bold text-[#4a55d4]">
        {workspace.account.initials}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[16px] font-semibold">{workspace.account.name}</h2>
        <p className="mt-1 text-[12px] text-[#738099]">{workspace.account.role} · {profile?.department ?? workspace.account.campus}</p>
        <p className="mt-1 text-[11px] text-[#738099]">{profile?.email ?? ""}{profile?.phone ? ` · ${profile.phone}` : ""}</p>
      </div>
      <span className="w-fit rounded-md bg-[#eaf6f1] px-2.5 py-1.5 text-[10px] font-semibold text-[#237b63]">Compte actif</span>
    </section>
  );
}

function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#152449]/45 p-4" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="workspace-dialog-title"
        className="w-full max-w-lg rounded-xl border border-[#e5e9f1] bg-white p-5 shadow-xl"
      >
        <div className="mb-4 flex items-start gap-3">
          <h2 id="workspace-dialog-title" className="flex-1 text-[16px] font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-md px-2 py-1 text-[18px] leading-none text-[#738099] hover:bg-[#f3f5fa]">×</button>
        </div>
        {children}
      </section>
    </div>
  );
}

function RequestDialog({
  title,
  resource,
  role,
  accountName,
  records,
  profile,
  onClose,
  onCreated,
}: {
  title: string;
  resource: string;
  role: WorkspaceDefinition["role"];
  accountName: string;
  records: WorkspaceRecord[];
  profile: { email: string; phone: string | null; address: string | null; department: string } | null;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [options, setOptions] = useState<Record<string, WorkspaceRecord[]>>({});
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [selectedProfessorIds, setSelectedProfessorIds] = useState<string[]>([]);
  const [roster, setRoster] = useState<WorkspaceRecord[]>([]);
  const examRole = role === "department"
    ? "DEPARTMENT_HEAD"
    : role === "director"
      ? "DIRECTOR"
      : "PROFESSOR";
  const allowedExamTypes = examTypesForRole(examRole);

  useEffect(() => {
    let active = true;
    const optionResources =
      resource === "messagerie"
        ? ["recipients"]
        : resource === "documents" && role === "professor"
          ? ["cours"]
        : resource === "absences" && role === "professor"
          ? ["cours"]
        : resource === "notes" && role === "professor"
          ? ["cours", "etudiants", "examens"]
          : resource === "equipe"
            ? ["cours", "equipe"]
            : resource === "inscriptions"
              ? ["cours", "etudiants"]
              : resource === "emploi-du-temps"
                ? ["cours", "groupes", "salles"]
                : resource === "examens"
                  ? ["cours", "salles"]
                  : resource === "cours"
                    ? ["equipe", ...(role === "director" ? ["departements"] : [])]
                    : [];
    if (!optionResources.length) return;

    Promise.all(
      optionResources.map(async (item) => {
        const response = await fetch(`/api/portal/${item}`, { cache: "no-store" });
        const result = (await response.json()) as { records?: WorkspaceRecord[] };
        if (!response.ok) throw new Error("Impossible de charger les options.");
        return [item, result.records ?? []] as const;
      }),
    )
      .then((items) => {
        if (active) setOptions(Object.fromEntries(items));
      })
      .catch(() => {
        if (active) setError("Impossible de charger les options du formulaire.");
      });

    return () => {
      active = false;
    };
  }, [resource, role]);

  useEffect(() => {
    if (resource !== "examens" || role !== "department" || !selectedCourseId) return;
    let active = true;
    fetch(`/api/portal/equipe?courseId=${encodeURIComponent(selectedCourseId)}`, { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as { records?: WorkspaceRecord[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Impossible de charger les enseignants du cours.");
        if (active) {
          setOptions((current) => ({ ...current, examProctors: result.records ?? [] }));
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Impossible de charger les enseignants du cours.");
      });
    return () => {
      active = false;
    };
  }, [resource, role, selectedCourseId]);

  useEffect(() => {
    if (resource !== "absences" || role !== "professor" || !selectedCourseId) return;
    let active = true;
    fetch(`/api/portal/etudiants?courseId=${encodeURIComponent(selectedCourseId)}`, { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as { records?: WorkspaceRecord[] };
        if (!response.ok) throw new Error("Impossible de charger le groupe.");
        if (active) setRoster(result.records ?? []);
      })
      .catch(() => {
        if (active) setError("Impossible de charger les étudiants de ce cours.");
      });
    return () => {
      active = false;
    };
  }, [resource, role, selectedCourseId]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const fields = new FormData(event.currentTarget);
      const value = (key: string) => String(fields.get(key) ?? "").trim();
      const dateValue = (key: string) => {
        const raw = value(key);
        const date = new Date(raw);
        if (!raw || Number.isNaN(date.getTime())) {
          throw new Error("Veuillez saisir une date et une heure valides.");
        }
        return date.toISOString();
      };
      let endpoint = resource;
      let method = "POST";
      let body: Record<string, unknown> = {};

      if (resource === "profile") {
        method = "PATCH";
        body = { name: value("name"), phone: value("phone") || null, address: value("address") || null };
      } else if (resource === "absences") {
        if (role === "professor") {
          const absentIds = new Set(fields.getAll("absentStudentIds").map(String));
          body = {
            courseId: value("courseId"),
            startsAt: dateValue("startsAt"),
            topic: value("topic"),
            entries: roster.map((student) => ({
              studentId: student.id ?? "",
              status: absentIds.has(student.id ?? "") ? "ABSENT" : "PRESENT",
            })),
          };
        } else {
          body = { attendanceRecordId: value("attendanceRecordId"), details: value("details") };
        }
      } else if (resource === "messagerie") {
        body = { recipientId: value("recipientId"), subject: value("title"), body: value("details") };
      } else if (resource === "evenements") {
        body = { title: value("title"), details: value("details"), location: value("location"), startsAt: dateValue("startsAt") };
      } else if (resource === "offres") {
        body = {
          title: value("title"),
          company: value("company"),
          description: value("details"),
          location: value("location"),
          offerType: value("offerType"),
          ...(value("deadline") ? { deadline: dateValue("deadline") } : {}),
        };
      } else if (resource === "documents" && role === "professor") {
        body = {
          courseId: value("courseId"),
          title: value("title"),
          details: value("details"),
          url: value("url"),
          mediaType: value("mediaType"),
        };
      } else if (resource === "bibliotheque") {
        body = { itemId: value("itemId") };
      } else if (resource === "notes") {
        if (role === "professor") {
          body = {
            courseId: value("courseId"),
            studentId: value("studentId"),
            examId: value("examId"),
            value: Number(value("grade")),
            maxValue: Number(value("maxValue") || 20),
            coefficient: Number(value("coefficient") || 1),
            comment: value("details"),
          };
        } else {
          method = "PATCH";
          body = { id: value("id"), published: true };
        }
      } else if (resource === "examens") {
        body = {
          courseId: value("courseId"),
          title: value("title"),
          type: value("type"),
          startsAt: dateValue("startsAt"),
          durationMin: Number(value("durationMin")),
          professorIds: fields.getAll("professorIds").map(String),
          ...(value("roomId") ? { roomId: value("roomId") } : {}),
        };
      } else if (resource === "salles") {
        body = {
          code: value("code"),
          building: value("building"),
          capacity: Number(value("capacity")),
        };
      } else if (resource === "cours") {
        body = {
          code: value("code"),
          title: value("title"),
          credits: Number(value("credits")),
          semester: Number(value("semester")),
          academicYear: value("academicYear"),
          program: value("program"),
          ...(value("departmentId") ? { departmentId: value("departmentId") } : {}),
          ...(value("professorId") ? { professorId: value("professorId") } : {}),
        };
      } else if (resource === "emploi-du-temps") {
        body = {
          courseId: value("courseId"),
          weekday: Number(value("weekday")),
          startsAt: value("startsAt"),
          endsAt: value("endsAt"),
          ...(value("groupId") ? { groupId: value("groupId") } : {}),
          ...(value("roomId") ? { roomId: value("roomId") } : {}),
        };
      } else if (resource === "departements") {
        body = { code: value("code"), name: value("name"), description: value("details") };
      } else if (resource === "equipe") {
        body = { courseId: value("courseId"), professorId: value("professorId") };
      } else if (resource === "inscriptions") {
        body = {
          courseId: value("courseId"),
          studentId: value("studentId"),
          academicYear: value("academicYear"),
          groupName: value("groupName"),
        };
      } else if (resource === "validations") {
        method = "PATCH";
        body = { id: value("id"), status: value("status"), decisionNote: value("details") };
      } else if (resource === "applications" && role !== "student") {
        method = "PATCH";
        body = { id: value("id"), status: value("status") };
      } else if (resource === "reclamations" && role !== "student") {
        method = "PATCH";
        body = { id: value("id"), status: value("status"), resolution: value("details") };
      } else if (resource === "etudiants" && role === "professor") {
        endpoint = "student-issues";
        body = {
          studentId: value("studentId"),
          title: value("title"),
          details: value("details"),
        };
      } else {
        if (resource === "gestion-academique") endpoint = "annonces";
        body = { title: value("title"), details: value("details") };
      }

      const response = await fetch(`/api/portal/${endpoint}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "L’opération a échoué.");
      onCreated();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "L’opération a échoué.");
    } finally {
      setSubmitting(false);
    }
  }

  const textInputClass = "h-10 rounded-lg border border-[#e5e9f1] px-3 text-[12px] font-normal outline-none focus:border-[#4a55d4]";
  const labelClass = "flex flex-col gap-1.5 text-[11px] font-semibold";
  const genericRequest = ["demandes", "documents", "stages", "reclamations", "annonces", "gestion-academique"].includes(resource);
  const optionsFor = (key: string) => options[key] ?? [];
  const showSelect = (name: string, label: string, items: WorkspaceRecord[], required = true) => (
    <label key={name} className={labelClass}>
      {label}
      <select name={name} required={required} className={textInputClass} defaultValue="">
        <option value="" disabled>Choisir…</option>
        {items.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
    </label>
  );
  const showText = (
    name: string,
    label: string,
    placeholder = "",
    type = "text",
    required = true,
    defaultValue?: string,
  ) => (
    <label key={name} className={labelClass}>
      {label}
      <input name={name} required={required} type={type} step={type === "number" ? "any" : undefined} placeholder={placeholder} defaultValue={defaultValue} className={textInputClass} />
    </label>
  );
  const showDetails = (label = "Message") => (
    <label className={labelClass}>
      {label}
      <textarea name="details" required rows={4} className="resize-y rounded-lg border border-[#e5e9f1] px-3 py-2.5 text-[12px] font-normal outline-none focus:border-[#4a55d4]" />
    </label>
  );

  return (
    <Dialog title={title} onClose={onClose}>
      <form className="flex max-h-[75vh] flex-col gap-3 overflow-y-auto" onSubmit={submit}>
        {resource === "profile" ? (
          <>
            {showText("name", "Nom complet", "", "text", true, accountName)}
            {showText("phone", "Téléphone", "+216 …", "tel", false, profile?.phone ?? "")}
            {showText("address", "Adresse", "Adresse de résidence", "text", false, profile?.address ?? "")}
          </>
        ) : resource === "absences" && role === "professor" ? (
          <>
            <label className={labelClass}>
              Cours
              <select
                name="courseId"
                required
                className={textInputClass}
                value={selectedCourseId}
                onChange={(event) => {
                  setSelectedCourseId(event.target.value);
                  setRoster([]);
                }}
              >
                <option value="" disabled>Choisir…</option>
                {optionsFor("cours").map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
            </label>
            {showText("startsAt", "Date et heure", "", "datetime-local")}
            {showText("topic", "Intitulé de la séance", "", "text", false)}
            {roster.length ? (
              <fieldset className="rounded-lg border border-[#e5e9f1] p-3">
                <legend className="px-1 text-[11px] font-semibold">Étudiants absents</legend>
                <div className="max-h-36 overflow-y-auto">
                  {roster.map((student) => (
                    <label key={student.id} className="flex items-center gap-2 py-1 text-[11px]">
                      <input type="checkbox" name="absentStudentIds" value={student.id} />
                      {student.title}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : (
              <p className="text-[11px] text-[#738099]">{selectedCourseId ? "Aucun étudiant inscrit à ce cours." : "Choisissez un cours pour charger le groupe."}</p>
            )}
          </>
        ) : resource === "absences" ? (
          <>
            {showSelect("attendanceRecordId", "Absence à justifier", records.filter((item) => item.status === "À justifier"))}
            {showDetails("Motif et précisions")}
          </>
        ) : resource === "etudiants" && role === "professor" ? (
          <>
            {showSelect("studentId", "Étudiant concerné", records)}
            {showText("title", "Objet du signalement", "Ex. Erreur sur le dossier administratif")}
            {showDetails("Informations à vérifier")}
          </>
        ) : resource === "messagerie" ? (
          <>
            {showSelect("recipientId", "Destinataire", optionsFor("recipients"))}
            {showText("title", "Objet")}
            {showDetails("Message")}
          </>
        ) : resource === "evenements" ? (
          <>
            {showText("title", "Nom de l’événement")}
            {showText("location", "Lieu")}
            {showText("startsAt", "Date et heure", "", "datetime-local")}
            {showDetails("Description")}
          </>
        ) : resource === "offres" ? (
          <>
            {showText("title", "Intitulé du poste")}
            {showText("company", "Entreprise")}
            {showText("location", "Lieu")}
            {showText("offerType", "Type (stage, emploi…)")}
            {showText("deadline", "Date limite", "", "date", false)}
            {showDetails("Description de l’offre")}
          </>
        ) : resource === "documents" && role === "professor" ? (
          <>
            {showSelect("courseId", "Cours", optionsFor("cours"))}
            {showText("title", "Titre du support")}
            {showText("url", "Lien du support", "https://…", "url")}
            {showText("mediaType", "Type (PDF, vidéo, lien)")}
            {showDetails("Description")}
          </>
        ) : resource === "bibliotheque" ? (
          showSelect("itemId", "Ouvrage", records)
        ) : resource === "notes" && role === "professor" ? (
          <>
            {showSelect("courseId", "Cours", optionsFor("cours"))}
            {showSelect("studentId", "Étudiant", optionsFor("etudiants"))}
            {showSelect("examId", "Évaluation", optionsFor("examens"))}
            {showText("grade", "Note obtenue", "0 à 20", "number")}
            {showText("maxValue", "Note maximale", "20", "number", false)}
            {showText("coefficient", "Coefficient", "1", "number", false)}
            {showDetails("Commentaire")}
          </>
        ) : resource === "notes" ? (
          <>
            {showSelect("id", "Note à valider", records.filter((item) => item.status === "À valider"))}
            <p className="text-[10px] leading-[1.6] text-[#738099]">La validation rendra cette note visible à l’étudiant.</p>
          </>
        ) : resource === "examens" ? (
          <>
            <label className={labelClass}>
              Cours
              <select
                name="courseId"
                required
                className={textInputClass}
                value={selectedCourseId}
                onChange={(event) => {
                  setSelectedCourseId(event.target.value);
                  setSelectedProfessorIds([]);
                }}
              >
                <option value="" disabled>Choisir…</option>
                {optionsFor("cours").map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
            </label>
            {showText("title", "Intitulé")}
            <label className={labelClass}>
              Type d’évaluation
              <select name="type" required defaultValue="" className={textInputClass}>
                <option value="" disabled>Choisir un type…</option>
                {allowedExamTypes.map((type) => (
                  <option key={type} value={type}>{EXAM_TYPE_LABELS[type]}</option>
                ))}
              </select>
            </label>
            {showText("startsAt", "Date et heure", "", "datetime-local")}
            {showText("durationMin", "Durée en minutes", "90", "number")}
            {showSelect("roomId", "Salle (facultative)", optionsFor("salles"), false)}
            {role === "department" ? (
              <fieldset className="rounded-lg border border-[#e5e9f1] p-3">
                <legend className="px-1 text-[11px] font-semibold">Enseignants surveillants (facultatif)</legend>
                <div className="max-h-36 overflow-y-auto">
                  {(selectedCourseId ? optionsFor("examProctors") : []).map((professor) => (
                    <label key={professor.id} className="flex items-center gap-2 py-1 text-[11px]">
                      <input
                        type="checkbox"
                        name="professorIds"
                        value={professor.id}
                        checked={selectedProfessorIds.includes(professor.id ?? "")}
                        onChange={(event) => setSelectedProfessorIds((current) =>
                          event.target.checked
                            ? [...current, professor.id ?? ""]
                            : current.filter((id) => id !== professor.id),
                        )}
                      />
                      {professor.title}
                    </label>
                  ))}
                  {!selectedCourseId ? (
                    <p className="text-[11px] text-[#738099]">Choisissez un cours pour voir ses enseignants affectés.</p>
                  ) : optionsFor("examProctors").length === 0 ? (
                    <p className="text-[11px] text-[#738099]">Aucun enseignant n’est affecté à ce cours.</p>
                  ) : null}
                </div>
              </fieldset>
            ) : null}
          </>
        ) : resource === "salles" ? (
          <>
            {showText("code", "Nom ou code de la salle")}
            {showText("building", "Bâtiment")}
            {showText("capacity", "Capacité (places)", "30", "number")}
          </>
        ) : resource === "cours" ? (
          <>
            {showText("code", "Code du cours")}
            {showText("title", "Nom du cours")}
            {showText("credits", "Crédits", "4", "number")}
            {showText("semester", "Semestre", "1", "number")}
            {showText("academicYear", "Année universitaire", "2026-2027")}
            {showText("program", "Filière")}
            {role === "director" ? showSelect("departmentId", "Département", optionsFor("departements")) : null}
            {showSelect("professorId", "Enseignant (facultatif)", optionsFor("equipe").filter((item) => item.status === "Enseignant"), false)}
          </>
        ) : resource === "emploi-du-temps" ? (
          <>
            {showSelect("courseId", "Cours", optionsFor("cours"))}
            {showText("weekday", "Jour (1 = lundi, 5 = vendredi)", "1", "number")}
            {showText("startsAt", "Heure de début", "", "time")}
            {showText("endsAt", "Heure de fin", "", "time")}
            {showSelect("groupId", "Groupe (facultatif)", optionsFor("groupes"), false)}
            {showSelect("roomId", "Salle (facultative)", optionsFor("salles"), false)}
          </>
        ) : resource === "departements" ? (
          <>
            {showText("code", "Code du département")}
            {showText("name", "Nom du département")}
            {showDetails("Description")}
          </>
        ) : resource === "equipe" ? (
          <>
            {showSelect("courseId", "Cours", optionsFor("cours"))}
            {showSelect("professorId", "Enseignant", optionsFor("equipe").filter((item) => item.status === "Enseignant"))}
          </>
        ) : resource === "inscriptions" ? (
          <>
            {showSelect("courseId", "Cours", optionsFor("cours"))}
            {showSelect("studentId", "Étudiant", optionsFor("etudiants"))}
            {showText("academicYear", "Année universitaire", "2026-2027")}
            {showText("groupName", "Groupe", "", "text", false)}
          </>
        ) : resource === "applications" && role !== "student" ? (
          <>
            {showSelect("id", "Candidature à traiter", records.filter((item) => ["Soumise", "En cours"].includes(item.status)))}
            <label className={labelClass}>
              Décision
              <select name="status" required className={textInputClass} defaultValue="">
                <option value="" disabled>Choisir une décision…</option>
                <option value="IN_REVIEW">Placer en cours d’examen</option>
                <option value="ACCEPTED">Accepter</option>
                <option value="REJECTED">Refuser</option>
              </select>
            </label>
          </>
        ) : resource === "reclamations" && role !== "student" ? (
          <>
            {showSelect("id", "Réclamation à traiter", records.filter((item) => ["En attente", "En cours d’examen", "À compléter"].includes(item.status)))}
            <label className={labelClass}>
              Décision
              <select name="status" required className={textInputClass} defaultValue="">
                <option value="" disabled>Choisir une décision…</option>
                <option value="IN_REVIEW">En cours d’examen</option>
                <option value="APPROVED">Résolue</option>
                <option value="REJECTED">Rejetée</option>
                <option value="NEEDS_INFO">Informations complémentaires</option>
              </select>
            </label>
            {showDetails("Réponse au demandeur")}
          </>
        ) : resource === "validations" ? (
          <>
            {showSelect("id", "Demande à traiter", records.filter((item) => ["En attente", "En cours d’examen", "À compléter"].includes(item.status)))}
            <label className={labelClass}>
              Décision
              <select name="status" required className={textInputClass} defaultValue="">
                <option value="" disabled>Choisir une décision…</option>
                <option value="IN_REVIEW">En cours d’examen</option>
                <option value="APPROVED">Approuver</option>
                <option value="REJECTED">Refuser</option>
                <option value="NEEDS_INFO">Informations complémentaires</option>
              </select>
            </label>
            {showDetails("Note de décision")}
          </>
        ) : genericRequest ? (
          <>
            {showText("title", "Objet")}
            {showDetails()}
          </>
        ) : null}
        {error ? <p role="alert" className="rounded-lg bg-[#fff5f4] p-3 text-[11px] leading-[1.6] text-[#a33c36]">{error}</p> : null}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-lg border border-[#e5e9f1] px-3.5 py-2.5 text-[12px] font-semibold text-[#738099]">Annuler</button>
          <button type="submit" disabled={submitting} className="rounded-lg bg-[#4a55d4] px-3.5 py-2.5 text-[12px] font-semibold text-white disabled:cursor-wait disabled:opacity-70">
            {submitting ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function OfferApplication({ offerId, onApplied }: { offerId: string; onApplied: () => void }) {
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  async function apply() {
    setError("");
    setSending(true);
    try {
      const response = await fetch("/api/portal/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offerId }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "La candidature n’a pas pu être envoyée.");
      onApplied();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "La candidature n’a pas pu être envoyée.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mt-4">
      {error ? <p role="alert" className="mb-2 text-[11px] text-[#a33c36]">{error}</p> : null}
      <button type="button" onClick={() => void apply()} disabled={sending} className="rounded-lg bg-[#4a55d4] px-3.5 py-2.5 text-[12px] font-semibold text-white disabled:opacity-70">
        {sending ? "Envoi…" : "Postuler"}
      </button>
    </div>
  );
}
