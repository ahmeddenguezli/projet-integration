"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/portal/Icon";
import { Dialog } from "@/components/portal/Dialog";
import { RequestDialog } from "@/components/portal/RequestDialog";
import { DepartmentManagementPage, UserManagementPage } from "@/components/portal/UserManagementPage";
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
  if (role === "department" && slug === "classes") return "Créer une classe";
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
  const [editingRecord, setEditingRecord] = useState<WorkspaceRecord | null>(null);
  const [assigningClass, setAssigningClass] = useState<WorkspaceRecord | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<WorkspaceRecord | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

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

  async function deleteRecord() {
    if (!deletingRecord?.id) return;
    setDeleteError("");
    setDeleting(true);
    try {
      const response = await fetch(`/api/portal/${page.slug}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: deletingRecord.id }),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Impossible de supprimer cet élément.");
      setDeletingRecord(null);
      setSuccessMessage("L’élément a été supprimé.");
      setLoading(true);
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Impossible de supprimer cet élément.");
    } finally {
      setDeleting(false);
    }
  }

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
                  setEditingRecord(null);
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
                        <div className="flex flex-wrap justify-end gap-1">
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
                          {record.canEdit && record.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                setLoadError("");
                                setSuccessMessage("");
                                setEditingRecord(record);
                                setFormOpen(true);
                              }}
                              className="rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-[#4a55d4] hover:bg-[#eef0ff]"
                            >
                              Modifier
                            </button>
                          ) : null}
                          {page.slug === "classes" && workspace.role === "department" && record.id ? (
                            <button
                              type="button"
                              disabled={Number(record.editValues?.studentCount ?? 0) >= Number(record.editValues?.capacity ?? 30)}
                              onClick={() => setAssigningClass(record)}
                              className="rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-[#237b63] hover:bg-[#eaf6f1] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {Number(record.editValues?.studentCount ?? 0) >= Number(record.editValues?.capacity ?? 30)
                                ? "Classe complète"
                                : "Affecter un étudiant"}
                            </button>
                          ) : null}
                          {record.canDelete && record.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError("");
                                setDeletingRecord(record);
                              }}
                              className="rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-[#a33c36] hover:bg-[#fff5f4]"
                            >
                              Supprimer
                            </button>
                          ) : record.canEdit && record.deleteBlockedReason ? (
                            <span
                              title={record.deleteBlockedReason}
                              className="rounded-md px-2.5 py-1.5 text-[10px] text-[#738099]"
                            >
                              Suppression bloquée
                            </span>
                          ) : null}
                        </div>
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
                    <div className="flex flex-wrap justify-end gap-1">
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
                      {record.canEdit && record.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            setLoadError("");
                            setSuccessMessage("");
                            setEditingRecord(record);
                            setFormOpen(true);
                          }}
                          className="rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-[#4a55d4] hover:bg-[#eef0ff]"
                        >
                          Modifier
                        </button>
                      ) : null}
                      {page.slug === "classes" && workspace.role === "department" && record.id ? (
                        <button
                          type="button"
                          disabled={Number(record.editValues?.studentCount ?? 0) >= Number(record.editValues?.capacity ?? 30)}
                          onClick={() => setAssigningClass(record)}
                          className="rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-[#237b63] hover:bg-[#eaf6f1] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {Number(record.editValues?.studentCount ?? 0) >= Number(record.editValues?.capacity ?? 30)
                            ? "Classe complète"
                            : "Affecter un étudiant"}
                        </button>
                      ) : null}
                      {record.canDelete && record.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError("");
                            setDeletingRecord(record);
                          }}
                          className="rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-[#a33c36] hover:bg-[#fff5f4]"
                        >
                          Supprimer
                        </button>
                      ) : record.canEdit && record.deleteBlockedReason ? (
                        <span
                          title={record.deleteBlockedReason}
                          className="rounded-md px-2.5 py-1.5 text-[10px] text-[#738099]"
                        >
                          Suppression bloquée
                        </span>
                      ) : null}
                    </div>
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
      {assigningClass?.id ? (
        <ClassStudentAssignmentDialog
          classId={assigningClass.id}
          classCode={assigningClass.title}
          specialtyId={String(assigningClass.editValues?.specialtyId ?? "")}
          studentCount={Number(assigningClass.editValues?.studentCount ?? 0)}
          capacity={Number(assigningClass.editValues?.capacity ?? 30)}
          onClose={() => setAssigningClass(null)}
          onAssigned={(studentName) => {
            setAssigningClass(null);
            setSuccessMessage(`${studentName} a été affecté à la classe ${assigningClass.title}.`);
            setLoading(true);
            setRefreshKey((value) => value + 1);
          }}
        />
      ) : null}
      {deletingRecord ? (
        <Dialog
          title={`Supprimer : ${deletingRecord.title}`}
          onClose={() => {
            if (!deleting) {
              setDeletingRecord(null);
              setDeleteError("");
            }
          }}
        >
          <p className="text-[12px] leading-[1.7] text-[#738099]">
            Cette action est définitive. Voulez-vous vraiment supprimer cet élément ?
          </p>
          {deleteError ? <p role="alert" className="mt-3 text-[11px] text-[#a33c36]">{deleteError}</p> : null}
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                setDeletingRecord(null);
                setDeleteError("");
              }}
              className="rounded-lg border border-[#e5e9f1] px-3 py-2 text-[11px] font-semibold disabled:opacity-50"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void deleteRecord()}
              className="rounded-lg bg-[#a33c36] px-3 py-2 text-[11px] font-semibold text-white disabled:opacity-50"
            >
              {deleting ? "Suppression…" : "Supprimer"}
            </button>
          </div>
        </Dialog>
      ) : null}
      {formOpen ? (
        <RequestDialog
          key={`${page.slug}-${editingRecord?.id ?? "new"}`}
          title={editingRecord ? `Modifier : ${editingRecord.title}` : action ?? "Nouvelle demande"}
          resource={page.slug}
          editingRecord={editingRecord}
          role={workspace.role}
          accountName={workspace.account.name}
          records={records}
          profile={profile}
          onCreated={() => {
            setFormOpen(false);
            setSuccessMessage(editingRecord ? "Les modifications ont été enregistrées." : "L’opération a été enregistrée.");
            setEditingRecord(null);
            setLoading(true);
            setRefreshKey((value) => value + 1);
          }}
          onClose={() => {
            setFormOpen(false);
            setEditingRecord(null);
          }}
        />
      ) : null}
    </main>
  );
}

type StudentAssignmentCandidate = {
  id: string;
  name: string;
  studentNumber: string | null;
  isActive: boolean;
  academicClassId: string | null;
  academicClass: { code: string } | null;
};

function ClassStudentAssignmentDialog({
  classId,
  classCode,
  specialtyId,
  studentCount,
  capacity,
  onClose,
  onAssigned,
}: {
  classId: string;
  classCode: string;
  specialtyId: string;
  studentCount: number;
  capacity: number;
  onClose: () => void;
  onAssigned: (studentName: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [students, setStudents] = useState<StudentAssignmentCandidate[]>([]);
  const [pageCount, setPageCount] = useState(1);
  const [loading, setLoading] = useState(true);
  const [savingStudentId, setSavingStudentId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "50",
        role: "STUDENT",
        q: query.trim(),
      });
      fetch(`/api/management/users?${params}`, { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          const result = await response.json() as {
            records?: StudentAssignmentCandidate[];
            pageCount?: number;
            error?: string;
          };
          if (!response.ok) throw new Error(result.error ?? "Impossible de charger les étudiants.");
          if (!controller.signal.aborted) {
            setStudents(result.records ?? []);
            setPageCount(result.pageCount ?? 1);
          }
        })
        .catch((cause: unknown) => {
          if (!controller.signal.aborted) {
            setError(cause instanceof Error ? cause.message : "Impossible de charger les étudiants.");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [page, query]);

  async function assignStudent(student: StudentAssignmentCandidate) {
    if (student.academicClassId === classId || !student.isActive) return;
    if (
      student.academicClassId &&
      !window.confirm(
        `${student.name} sera déplacé(e) de la classe ${student.academicClass?.code ?? "actuelle"} vers ${classCode}. Son groupe actuel sera retiré.`,
      )
    ) {
      return;
    }

    setSavingStudentId(student.id);
    setError("");
    try {
      const response = await fetch("/api/management/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: student.id,
          academicClassId: classId,
          specialtyId,
          groupId: null,
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Impossible d’affecter cet étudiant.");
      onAssigned(student.name);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible d’affecter cet étudiant.");
    } finally {
      setSavingStudentId("");
    }
  }

  return (
    <Dialog
      title={`Affecter un étudiant · ${classCode}`}
      onClose={() => {
        if (!savingStudentId) onClose();
      }}
    >
      <p className="mb-3 text-[11px] leading-[1.6] text-[#738099]">
        Effectif : {studentCount}/{capacity}. Recherchez un étudiant du département. Une affectation dans une autre classe demande confirmation et retire son ancien groupe.
      </p>
      <label className="mb-3 block">
        <span className="sr-only">Rechercher un étudiant</span>
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
          placeholder="Nom, e-mail ou matricule étudiant…"
          className="h-10 w-full rounded-lg border border-[#e5e9f1] px-3 text-[12px] outline-none focus:border-[#4a55d4]"
        />
      </label>
      {error ? <p role="alert" className="mb-3 rounded-lg bg-[#fff5f4] p-2.5 text-[11px] text-[#a33c36]">{error}</p> : null}
      <div className="max-h-72 overflow-y-auto rounded-lg border border-[#e5e9f1]">
        {loading ? (
          <p role="status" className="p-4 text-center text-[11px] text-[#738099]">Chargement des étudiants…</p>
        ) : students.length ? (
          <ul className="divide-y divide-[#e5e9f1]">
            {students.map((student) => {
              const alreadyAssigned = student.academicClassId === classId;
              return (
                <li key={student.id} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-semibold">{student.name}</p>
                    <p className="mt-1 text-[10px] text-[#738099]">
                      {student.studentNumber ?? "Sans matricule"}
                      {student.academicClass ? ` · ${student.academicClass.code}` : " · Sans classe"}
                      {!student.isActive ? " · Compte inactif" : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={alreadyAssigned || !student.isActive || !!savingStudentId}
                    onClick={() => void assignStudent(student)}
                    className="shrink-0 rounded-md bg-[#eaf6f1] px-2.5 py-1.5 text-[10px] font-semibold text-[#237b63] disabled:cursor-not-allowed disabled:bg-[#f3f5fa] disabled:text-[#738099]"
                  >
                    {savingStudentId === student.id
                      ? "Affectation…"
                      : alreadyAssigned
                        ? "Déjà affecté"
                        : student.academicClassId
                          ? "Changer de classe"
                          : "Affecter"}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="p-4 text-center text-[11px] text-[#738099]">Aucun étudiant trouvé dans votre département.</p>
        )}
      </div>
      {pageCount > 1 ? (
        <div className="mt-3 flex items-center justify-between">
          <button
            type="button"
            disabled={page <= 1 || loading || !!savingStudentId}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            className="rounded-md border border-[#e5e9f1] px-2.5 py-1.5 text-[11px] disabled:opacity-40"
          >
            Précédent
          </button>
          <span className="text-[10px] text-[#738099]">Page {page} sur {pageCount}</span>
          <button
            type="button"
            disabled={page >= pageCount || loading || !!savingStudentId}
            onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
            className="rounded-md border border-[#e5e9f1] px-2.5 py-1.5 text-[11px] disabled:opacity-40"
          >
            Suivant
          </button>
        </div>
      ) : null}
      <div className="mt-4 flex justify-end">
        <button
          type="button"
          disabled={!!savingStudentId}
          onClick={onClose}
          className="rounded-lg border border-[#e5e9f1] px-3 py-2 text-[11px] font-semibold disabled:opacity-50"
        >
          Fermer
        </button>
      </div>
    </Dialog>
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
