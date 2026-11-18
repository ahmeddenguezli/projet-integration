"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/portal/Icon";
import {
  studentCourses,
  studentDays,
  studentResults,
  studentServices,
  studentStats,
} from "@/lib/student";

const noteTone = {
  success: "text-[#237b63]",
  warning: "text-[#a36c16]",
  muted: "text-[#738099]",
};

export function StudentDashboard() {
  const [dayIndex, setDayIndex] = useState(0);
  const day = studentDays[dayIndex];

  return (
    <main className="flex flex-col gap-6 px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8 xl:p-8">
      <header>
        <p className="text-[11px] font-semibold text-[#4a55d4]">TABLEAU DE BORD ÉTUDIANT</p>
        <h1 className="mt-[5px] text-[28px] font-bold leading-[1.45]">Bonjour Amira 👋</h1>
        <p className="mt-[5px] text-[12px] text-[#738099]">
          Lundi 12 octobre 2026 · TI2 — Groupe A · Semestre 3
        </p>
      </header>

      <section className="flex flex-col gap-4 rounded-xl bg-[#152449] p-5 sm:flex-row sm:items-center">
        <span className="flex size-[42px] shrink-0 items-center justify-center rounded-lg bg-white/8">
          <Icon name="calendar-clock" width={24} height={24} alt="" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold text-[#b8c3df]">VOTRE JOURNÉE EN UN COUP D’ŒIL</p>
          <p className="mt-[5px] text-[19px] font-semibold text-white">Bases de données · 08:30</p>
          <p className="mt-[5px] text-[12px] text-[#b8c3df]">
            Salle B204 · Leïla Mansour · 3 cours aujourd’hui
          </p>
        </div>
        <Link
          href="/#planning"
          className="inline-flex items-center gap-2 self-start rounded-lg border border-[#4a55d4] bg-[#4a55d4] px-3.5 py-2.5 text-[12px] font-semibold text-white sm:self-center"
        >
          <Icon name="arrow-right" width={16} height={16} alt="" />
          Voir mon planning
        </Link>
      </section>

      <section className="grid grid-cols-2 gap-4 xl:grid-cols-4" aria-label="Synthèse">
        {studentStats.map((stat) => (
          <article
            key={stat.label}
            className="min-h-[114px] rounded-xl border border-[#e5e9f1] bg-white p-[18px]"
          >
            <p className="text-[12px] leading-[1.6] font-medium text-[#738099]">{stat.label}</p>
            <p className="text-[28px] leading-[1.6] font-bold">{stat.value}</p>
            <p className={`text-[11px] leading-[1.6] ${noteTone[stat.tone]}`}>{stat.note}</p>
          </article>
        ))}
      </section>

      <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
        <section
          id="planning"
          className="scroll-mt-6 flex flex-1 flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5"
        >
          <div className="flex items-center gap-3">
            <h2 className="flex-1 text-[16px] font-semibold">Mon emploi du temps</h2>
            <a href="#planning" className="text-[12px] font-semibold text-[#4a55d4]">
              Planning
            </a>
          </div>
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-semibold">Lundi 12 octobre</p>
            <span className="rounded-md bg-[#eef0ff] px-2 py-1 text-[11px] font-semibold text-[#4a55d4]">
              Semaine 42
            </span>
          </div>
          <div className="flex gap-1.5 rounded-lg bg-[#eef0ff] p-1" role="tablist">
            {studentDays.map((item, index) => (
              <button
                key={item.label}
                type="button"
                role="tab"
                aria-selected={index === dayIndex}
                onClick={() => setDayIndex(index)}
                className={`flex-1 rounded-md px-1.5 py-2 text-[12px] ${
                  index === dayIndex
                    ? "bg-white font-semibold text-[#4a55d4]"
                    : "text-[#738099]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          {day.sessions.length === 0 ? (
            <p className="rounded-lg bg-[#f8f9fc] p-3 text-[12px] text-[#738099]">
              Aucune séance n’est indiquée pour {day.label}. Le détail des autres journées
              viendra du serveur.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {day.sessions.map((session) => (
                <li
                  key={session.start}
                  className="flex items-center gap-3 rounded-lg bg-[#f8f9fc] p-3"
                >
                  <p className="w-[47px] shrink-0">
                    <span className="block text-[13px] font-bold">{session.start}</span>
                    <span className="block text-[10px] text-[#738099]">{session.end}</span>
                  </p>
                  <span className="h-[42px] w-[3px] shrink-0 rounded-sm bg-[#4a55d4]" />
                  <p className="min-w-0">
                    <span className="block text-[13px] font-semibold">{session.title}</span>
                    <span className="mt-[5px] block text-[11px] text-[#738099]">{session.detail}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
          <a href="#planning" className="text-[12px] font-semibold text-[#4a55d4]">
            Voir la semaine complète →
          </a>
        </section>

        <section
          id="resultats"
          className="scroll-mt-6 flex w-full flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5 xl:w-[356px]"
        >
          <div className="flex items-center gap-3">
            <h2 className="flex-1 text-[16px] font-semibold">Mes derniers résultats</h2>
            <a href="#resultats" className="text-[12px] font-semibold text-[#4a55d4]">
              Tout voir
            </a>
          </div>
          <div className="flex items-center gap-2.5 rounded-lg bg-[#eef0ff] p-3.5">
            <p className="min-w-0 flex-1">
              <span className="block text-[28px] font-bold text-[#4a55d4]">14,8 / 20</span>
              <span className="block text-[11px] text-[#738099]">Moyenne du semestre 3</span>
            </p>
            <Icon name="trending-up" width={30} height={30} alt="" />
          </div>
          <ul>
            {studentResults.map((result, index) => (
              <li
                key={result.title}
                className={index > 0 ? "mt-4 border-t border-[#e5e9f1] pt-4" : undefined}
              >
                <p className="text-[13px] font-semibold">
                  {result.title}
                  <span className="text-[11px] font-semibold"> · {result.score}</span>
                </p>
                <p className="text-[11px] leading-[1.7] text-[#738099]">{result.detail}</p>
              </li>
            ))}
          </ul>
          <p className="text-[10px] text-[#738099]">
            Résultats provisoires · Mis à jour le 9 octobre
          </p>
        </section>
      </div>

      <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
        <section
          id="cours"
          className="scroll-mt-6 flex flex-1 flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5"
        >
          <div className="flex items-center gap-3">
            <h2 className="flex-1 text-[16px] font-semibold">Mes cours</h2>
            <span className="text-[12px] font-semibold text-[#4a55d4]">6 cours</span>
          </div>
          <ul>
            {studentCourses.map((course, index) => (
              <li
                key={course.title}
                className={index > 0 ? "mt-4 border-t border-[#e5e9f1] pt-4" : undefined}
              >
                <p className="text-[13px] font-semibold">
                  {course.title}
                  <span className="text-[11px] font-semibold text-[#4a55d4]"> · {course.meta}</span>
                </p>
                <p className="text-[11px] leading-[1.7] text-[#738099]">{course.detail}</p>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-[#a36c16]">
            Prochaine remise : mini-projet web · 16 octobre
          </p>
        </section>

        <section
          id="absences"
          className="scroll-mt-6 flex w-full flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5 xl:w-[356px]"
        >
          <h2 className="text-[16px] font-semibold">Suivi des absences</h2>
          <div className="flex items-center gap-3">
            <p className="text-[34px] font-bold">2</p>
            <p className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold">séances manquées</span>
              <span className="block text-[11px] text-[#738099]">3 h au total · Semestre 3</span>
            </p>
            <Icon name="user-check-accent" width={24} height={24} alt="" />
          </div>
          <ul>
            <li>
              <p className="text-[13px] font-semibold">
                Mathématiques · 6 oct.
                <span className="text-[11px] font-semibold text-[#237b63]"> · Justifiée</span>
              </p>
              <p className="text-[11px] leading-[1.7] text-[#738099]">1 h 30 · Justificatif accepté</p>
            </li>
            <li className="mt-4 border-t border-[#e5e9f1] pt-4">
              <p className="text-[13px] font-semibold">
                Réseaux · 9 oct.
                <span className="text-[11px] font-semibold text-[#a36c16]"> · À justifier</span>
              </p>
              <p className="text-[11px] leading-[1.7] text-[#738099]">1 h 30 · Justificatif à déposer</p>
            </li>
          </ul>
          <p className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#e5e9f1] bg-white px-3.5 py-2.5 text-[12px] font-semibold text-[#4a55d4]">
            <Icon name="upload" width={16} height={16} alt="" />
            Déposer un justificatif
          </p>
          <p className="text-[11px] text-[#738099]">
            Le dépôt du fichier nécessite une connexion au serveur. Aucun envoi n’est effectué depuis cette page.
          </p>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <section id="stage" className="scroll-mt-6 flex flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5">
          <h2 className="text-[16px] font-semibold">Mon stage de perfectionnement</h2>
          <span className="w-fit rounded-md bg-[#fff5e2] px-2 py-1 text-[11px] font-semibold text-[#a36c16]">
            Recherche en cours
          </span>
          <p className="text-[16px] font-semibold">Votre prochaine expérience commence ici.</p>
          <p className="text-[12px] text-[#738099]">
            Stage de 4 semaines · Février 2027. Préparez votre CV et trouvez une entreprise partenaire.
          </p>
          <div className="rounded-lg bg-[#f8f9fc] p-3">
            <p className="text-[13px] font-semibold">Développement web · Sofrecom</p>
            <p className="mt-1.5 text-[11px] text-[#738099]">Tunis · Stage · Publiée le 9 octobre</p>
          </div>
          <a
            href="#stage"
            className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#4a55d4] bg-[#4a55d4] px-3.5 py-2.5 text-[12px] font-semibold text-white"
          >
            <Icon name="arrow-up-right" width={16} height={16} alt="" />
            Découvrir les offres
          </a>
        </section>

        <section id="documents" className="scroll-mt-6 flex flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5">
          <div className="flex items-center gap-3">
            <h2 className="flex-1 text-[16px] font-semibold">Mes documents</h2>
            <span className="text-[12px] font-semibold text-[#4a55d4]">Dossier</span>
          </div>
          <ul>
            <li>
              <p className="text-[13px] font-semibold">
                Attestation d’inscription
                <span className="text-[11px] font-semibold text-[#4a55d4]"> · ↓</span>
              </p>
              <p className="text-[11px] leading-[1.7] text-[#738099]">PDF · 124 Ko · 1 octobre</p>
            </li>
            <li className="mt-4 border-t border-[#e5e9f1] pt-4">
              <p className="text-[13px] font-semibold">
                Relevé de notes · S2
                <span className="text-[11px] font-semibold text-[#4a55d4]"> · ↓</span>
              </p>
              <p className="text-[11px] leading-[1.7] text-[#738099]">PDF · 218 Ko · 15 juillet</p>
            </li>
          </ul>
          <p className="text-[12px] text-[#738099]">
            Vos documents officiels, disponibles à tout moment.
          </p>
          <p className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#e5e9f1] px-3.5 py-2.5 text-[12px] font-semibold text-[#4a55d4]">
            <Icon name="plus" width={16} height={16} alt="" />
            Demander une attestation
          </p>
          <p className="text-[11px] text-[#738099]">
            Le téléchargement et les nouvelles attestations nécessitent le serveur. Les fichiers ne sont pas joints à cette maquette.
          </p>
        </section>

        <section id="demandes" className="scroll-mt-6 flex flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5">
          <div className="flex items-center gap-3">
            <h2 className="flex-1 text-[16px] font-semibold">Mes demandes</h2>
            <a href="#demandes" className="text-[12px] font-semibold text-[#4a55d4]">
              Historique
            </a>
          </div>
          <ul>
            <li>
              <p className="text-[13px] font-semibold">
                Attestation de présence
                <span className="text-[11px] font-semibold text-[#a36c16]"> · En cours</span>
              </p>
              <p className="text-[11px] leading-[1.7] text-[#738099]">Demande du 9 octobre · N° 2481</p>
            </li>
            <li className="mt-4 border-t border-[#e5e9f1] pt-4">
              <p className="text-[13px] font-semibold">
                Convention de stage
                <span className="text-[11px] font-semibold text-[#237b63]"> · Validée</span>
              </p>
              <p className="text-[11px] leading-[1.7] text-[#738099]">Demande du 7 octobre · N° 2463</p>
            </li>
          </ul>
          <p className="text-[12px] text-[#738099]">Délai moyen de traitement : 2 jours ouvrables.</p>
          <p className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#4a55d4] bg-[#4a55d4] px-3.5 py-2.5 text-[12px] font-semibold text-white">
            <Icon name="plus-white" width={16} height={16} alt="" />
            Nouvelle demande
          </p>
          <p className="text-[11px] text-[#738099]">
            Créer une demande nécessite le serveur. Ce bouton n’enregistre rien.
          </p>
        </section>
      </div>

      <section id="campus" className="scroll-mt-6 flex flex-col gap-4 rounded-xl border border-[#e5e9f1] bg-white p-5">
        <h2 className="text-[16px] font-semibold">À la une du campus</h2>
        <div className="grid gap-5 md:grid-cols-2">
          <article className="flex flex-col gap-[7px]">
            <span className="w-fit rounded-md bg-[#eef0ff] px-2 py-1 text-[11px] font-semibold text-[#4a55d4]">
              Scolarité
            </span>
            <h3 className="text-[13px] font-semibold">Examens du S3 : les dates sont publiées</h3>
            <p className="text-[12px] text-[#738099]">
              Du 4 au 16 janvier 2027 · Consultez le calendrier des examens.
            </p>
            <a href="#campus" className="text-[12px] font-semibold text-[#4a55d4]">
              Consulter le calendrier →
            </a>
          </article>
          <article className="flex flex-col gap-[7px]">
            <span className="w-fit rounded-md bg-[#eef0ff] px-2 py-1 text-[11px] font-semibold text-[#4a55d4]">
              Vie étudiante
            </span>
            <h3 className="text-[13px] font-semibold">Forum des clubs · 15 octobre</h3>
            <p className="text-[12px] text-[#738099]">
              Découvrez les associations du campus, de 12 h à 14 h, dans le hall central.
            </p>
            <a href="#campus" className="text-[12px] font-semibold text-[#4a55d4]">
              Voir les événements →
            </a>
          </article>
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
        <p>ISET de Radès · 2026–2027</p>
        <p className="whitespace-nowrap">Aide · Confidentialité</p>
      </footer>
    </main>
  );
}
