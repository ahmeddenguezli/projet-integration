"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/portal/Icon";
import { studentServices } from "@/lib/student";

type DashboardRecord = {
  id: string;
  title: string;
  detail: string;
  date: string;
  status: string;
  category: string;
};

type DashboardData = {
  user: {
    name: string;
    program: string | null;
    yearLevel: number | null;
    groupName: string | null;
  };
  stats: { label: string; value: string; note: string; tone: string }[];
  timetable: DashboardRecord[];
  grades: DashboardRecord[];
  absences: DashboardRecord[];
  courses: DashboardRecord[];
  requests: DashboardRecord[];
  offers: DashboardRecord[];
  documents: DashboardRecord[];
  announcements: DashboardRecord[];
  events: DashboardRecord[];
};

type StudentIdentity = {
  name: string;
  program: string | null;
  yearLevel: number | null;
  groupName: string | null;
};

const weekDays = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi"];
const toneClasses: Record<string, string> = {
  success: "text-[#237b63]",
  warning: "text-[#a36c16]",
  muted: "text-[#738099]",
};

export function StudentDashboard({ user }: { user: StudentIdentity }) {
  const [dayIndex, setDayIndex] = useState(0);
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/portal/overview", { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as DashboardData & { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Impossible de charger le tableau de bord.");
        if (active) setData(result);
      })
      .catch(() => {
        if (active) setError("Les données du tableau de bord ne sont pas disponibles.");
      });

    return () => {
      active = false;
    };
  }, []);

  const day = weekDays[dayIndex];
  const daySessions = data?.timetable.filter((session) => session.date.startsWith(day)) ?? [];
  const nextSession = data?.timetable[0];
  const firstName = user.name.split(/\s+/)[0];
  const academicContext = [
    user.program,
    user.yearLevel ? `Niveau ${user.yearLevel}` : null,
    user.groupName,
  ].filter(Boolean).join(" · ");

  return (
    <main className="flex flex-col gap-6 px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8 xl:p-8">
      <header>
        <p className="text-[11px] font-semibold text-[#4a55d4]">TABLEAU DE BORD ÉTUDIANT</p>
        <h1 className="mt-[5px] text-[28px] font-bold leading-[1.45]">Bonjour {firstName} 👋</h1>
        <p className="mt-[5px] text-[12px] text-[#738099]">{academicContext || "Votre espace étudiant"}</p>
      </header>

      {error ? (
        <div role="alert" className="rounded-lg border border-[#f1c8c5] bg-[#fff5f4] p-3 text-[12px] text-[#a33c36]">
          {error}
          <button type="button" onClick={() => window.location.reload()} className="ml-2 font-semibold underline">
            Réessayer
          </button>
        </div>
      ) : null}

      <section className="flex flex-col gap-4 rounded-xl bg-[#152449] p-5 sm:flex-row sm:items-center">
        <span className="flex size-[42px] shrink-0 items-center justify-center rounded-lg bg-white/8">
          <Icon name="calendar-clock" width={24} height={24} alt="" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold text-[#b8c3df]">VOTRE JOURNÉE EN UN COUP D’ŒIL</p>
          <p className="mt-[5px] text-[19px] font-semibold text-white">
            {nextSession?.title ?? "Aucune séance planifiée"}
          </p>
          <p className="mt-[5px] text-[12px] text-[#b8c3df]">
            {nextSession ? `${nextSession.date} · ${nextSession.detail}` : "Votre prochain cours apparaîtra ici."}
          </p>
        </div>
        <Link
          href="/emploi-du-temps"
          className="inline-flex items-center gap-2 self-start rounded-lg border border-[#4a55d4] bg-[#4a55d4] px-3.5 py-2.5 text-[12px] font-semibold text-white sm:self-center"
        >
          <Icon name="arrow-right" width={16} height={16} alt="" />
          Voir mon planning
        </Link>
      </section>

      <section className="grid grid-cols-2 gap-4 xl:grid-cols-4" aria-label="Synthèse">
        {(data?.stats ?? []).map((stat) => (
          <article key={stat.label} className="min-h-[114px] rounded-xl border border-[#e5e9f1] bg-white p-[18px]">
            <p className="text-[12px] leading-[1.6] font-medium text-[#738099]">{stat.label}</p>
            <p className="text-[28px] leading-[1.6] font-bold">{stat.value}</p>
            <p className={`text-[11px] leading-[1.6] ${toneClasses[stat.tone] ?? toneClasses.muted}`}>{stat.note}</p>
          </article>
        ))}
        {!data && !error ? (
          <div className="col-span-2 min-h-[114px] animate-pulse rounded-xl bg-white xl:col-span-4" aria-label="Chargement des indicateurs" />
        ) : null}
      </section>

      <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
        <section id="planning" className="scroll-mt-6 flex flex-1 flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5">
          <div className="flex items-center gap-3">
            <h2 className="flex-1 text-[16px] font-semibold">Mon emploi du temps</h2>
            <Link href="/emploi-du-temps" className="text-[12px] font-semibold text-[#4a55d4]">Planning</Link>
          </div>
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-semibold">{day}</p>
            <span className="rounded-md bg-[#eef0ff] px-2 py-1 text-[11px] font-semibold text-[#4a55d4]">Planning enregistré</span>
          </div>
          <div className="flex gap-1.5 rounded-lg bg-[#eef0ff] p-1" role="tablist">
            {weekDays.map((label, index) => (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={index === dayIndex}
                onClick={() => setDayIndex(index)}
                className={`flex-1 rounded-md px-1.5 py-2 text-[12px] ${index === dayIndex ? "bg-white font-semibold text-[#4a55d4]" : "text-[#738099]"}`}
              >
                {label.slice(0, 3)}
              </button>
            ))}
          </div>
          {daySessions.length ? (
            <ul className="flex flex-col gap-3">
              {daySessions.map((session) => (
                <li key={session.id} className="flex items-center gap-3 rounded-lg bg-[#f8f9fc] p-3">
                  <p className="w-[110px] shrink-0 text-[12px] font-bold">{session.date.split(" · ").at(-1)}</p>
                  <span className="h-[42px] w-[3px] shrink-0 rounded-sm bg-[#4a55d4]" />
                  <p className="min-w-0">
                    <span className="block text-[13px] font-semibold">{session.title}</span>
                    <span className="mt-[5px] block text-[11px] text-[#738099]">{session.detail}</span>
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg bg-[#f8f9fc] p-3 text-[12px] text-[#738099]">
              {data ? `Aucune séance enregistrée pour ${day}.` : "Chargement de votre planning…"}
            </p>
          )}
          <Link href="/emploi-du-temps" className="text-[12px] font-semibold text-[#4a55d4]">Voir la semaine complète →</Link>
        </section>

        <section id="resultats" className="scroll-mt-6 flex w-full flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5 xl:w-[356px]">
          <div className="flex items-center gap-3">
            <h2 className="flex-1 text-[16px] font-semibold">Mes derniers résultats</h2>
            <Link href="/notes" className="text-[12px] font-semibold text-[#4a55d4]">Tout voir</Link>
          </div>
          <RecordList records={data?.grades.slice(0, 4) ?? []} empty="Aucun résultat publié." />
        </section>
      </div>

      <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
        <section id="cours" className="scroll-mt-6 flex flex-1 flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5">
          <div className="flex items-center gap-3">
            <h2 className="flex-1 text-[16px] font-semibold">Mes cours</h2>
            <span className="text-[12px] font-semibold text-[#4a55d4]">{data?.courses.length ?? "—"} cours</span>
          </div>
          <RecordList records={data?.courses.slice(0, 5) ?? []} empty="Aucun cours n’est associé à votre inscription." />
          <Link href="/cours" className="text-[12px] font-semibold text-[#4a55d4]">Consulter mes cours →</Link>
        </section>

        <section id="absences" className="scroll-mt-6 flex w-full flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5 xl:w-[356px]">
          <h2 className="text-[16px] font-semibold">Suivi des absences</h2>
          <div className="flex items-center gap-3">
            <p className="text-[34px] font-bold">{data?.absences.length ?? "—"}</p>
            <p className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold">séances à suivre</span>
              <span className="block text-[11px] text-[#738099]">Données de présence enregistrées</span>
            </p>
            <Icon name="user-check-accent" width={24} height={24} alt="" />
          </div>
          <RecordList records={data?.absences.slice(0, 3) ?? []} empty="Aucune absence à signaler." />
          <Link href="/absences" className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#e5e9f1] bg-white px-3.5 py-2.5 text-[12px] font-semibold text-[#4a55d4]">
            <Icon name="upload" width={16} height={16} alt="" />
            Consulter les absences
          </Link>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <section id="stage" className="scroll-mt-6 flex flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5">
          <h2 className="text-[16px] font-semibold">Stages et offres</h2>
          <RecordList records={data?.offers.slice(0, 2) ?? []} empty="Aucune offre publiée pour le moment." />
          <Link href="/offres" className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#4a55d4] bg-[#4a55d4] px-3.5 py-2.5 text-[12px] font-semibold text-white">
            <Icon name="arrow-up-right" width={16} height={16} alt="" />
            Découvrir les offres
          </Link>
        </section>

        <section id="documents" className="scroll-mt-6 flex flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5">
          <div className="flex items-center gap-3">
            <h2 className="flex-1 text-[16px] font-semibold">Mes documents</h2>
            <Link href="/documents" className="text-[12px] font-semibold text-[#4a55d4]">Dossier</Link>
          </div>
          <RecordList records={data?.documents.slice(0, 3) ?? []} empty="Aucun document ni demande de document." />
          <Link href="/documents" className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#e5e9f1] px-3.5 py-2.5 text-[12px] font-semibold text-[#4a55d4]">
            <Icon name="plus" width={16} height={16} alt="" />
            Demander un document
          </Link>
        </section>

        <section id="demandes" className="scroll-mt-6 flex flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5">
          <div className="flex items-center gap-3">
            <h2 className="flex-1 text-[16px] font-semibold">Mes demandes</h2>
            <Link href="/demandes" className="text-[12px] font-semibold text-[#4a55d4]">Historique</Link>
          </div>
          <RecordList records={data?.requests.slice(0, 3) ?? []} empty="Aucune demande enregistrée." />
          <Link href="/demandes" className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#4a55d4] bg-[#4a55d4] px-3.5 py-2.5 text-[12px] font-semibold text-white">
            <Icon name="plus-white" width={16} height={16} alt="" />
            Nouvelle demande
          </Link>
        </section>
      </div>

      <section id="campus" className="scroll-mt-6 flex flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5">
        <h2 className="text-[16px] font-semibold">À la une du campus</h2>
        <div className="grid gap-5 md:grid-cols-2">
          <RecordList records={data?.announcements.slice(0, 2) ?? []} empty="Aucune annonce publiée." />
          <RecordList records={data?.events.slice(0, 2) ?? []} empty="Aucun événement publié." />
        </div>
      </section>

      <section id="services" className="scroll-mt-6 flex flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5">
        <h2 className="text-[16px] font-semibold">Tous mes services</h2>
        <p className="text-[12px] text-[#738099]">Un accès direct à tout votre parcours universitaire.</p>
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          {studentServices.map((group) => (
            <div key={group.title} className="flex flex-col gap-3">
              <h3 className="flex items-center gap-[9px] text-[13px] font-bold">
                <Icon name={group.icon} width={19} height={19} alt="" />
                {group.title}
              </h3>
              <ul>
                {group.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="block text-[12px] leading-[2.4] text-[#738099]">
                      {link.label} →
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <footer className="flex items-start justify-between pt-2 text-[10px] text-[#738099]">
        <p>ISET de Radès</p>
        <Link href="/profil" className="whitespace-nowrap">Mon profil</Link>
      </footer>
    </main>
  );
}

function RecordList({ records, empty }: { records: DashboardRecord[]; empty: string }) {
  if (!records.length) {
    return <p className="text-[12px] leading-[1.7] text-[#738099]">{empty}</p>;
  }

  return (
    <ul className="flex flex-col gap-3">
      {records.map((item) => (
        <li key={item.id} className="border-t border-[#e5e9f1] pt-3 first:border-0 first:pt-0">
          <p className="text-[13px] font-semibold">{item.title}</p>
          <p className="mt-1 text-[11px] leading-[1.7] text-[#738099]">{item.detail}</p>
          <p className="mt-1 text-[10px] text-[#738099]">{item.date} · {item.status}</p>
        </li>
      ))}
    </ul>
  );
}
