"use client";

import { useState } from "react";
import Link from "next/link";
import { TIME_SLOTS } from "@/lib/time-slots";
import { weekDays } from "@/lib/student";

export function Timetable() {
  const [dayId, setDayId] = useState(weekDays[0].id);
  const day = weekDays.find((item) => item.id === dayId) ?? weekDays[0];

  return (
    <section id="emploi" className="rounded-xl border border-line bg-white p-5 md:col-span-2 xl:col-span-1 xl:col-start-1 xl:row-start-1">
      <div className="flex items-center gap-3">
        <h2 className="min-w-0 flex-1 text-base font-semibold leading-[1.45] text-ink">
          Mon emploi du temps
        </h2>
        <span className="text-xs font-semibold text-brand">Planning</span>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-[13px] font-semibold text-ink">{day.date}</p>
        <span className="rounded-md bg-brand-soft px-2 py-1 text-[11px] font-semibold text-brand">
          Semaine 42
        </span>
      </div>
      <div className="mt-4 flex gap-1.5 rounded-lg bg-brand-soft p-1" role="tablist" aria-label="Jours de la semaine">
        {weekDays.map((item) => {
          const selected = item.id === day.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setDayId(item.id)}
              className={`flex-1 rounded-md px-1.5 py-2 text-xs leading-[1.45] ${
                selected ? "bg-white font-semibold text-brand" : "text-muted"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {day.sessions.length > 0 ? (
        <ul className="mt-4 flex flex-col gap-3">
          {day.sessions.map((session) => (
            <li key={session.start} className="flex items-center gap-3 rounded-lg bg-surface p-3">
              <span className="w-[52px] shrink-0 leading-[1.45]">
                <span className="block text-[13px] font-bold text-ink">{slotOfStart(session.start)}</span>
                <span className="block text-[10px] text-ink">{session.start}</span>
                <span className="block text-[10px] text-muted">{session.end}</span>
              </span>
              <span className="h-[42px] w-[3px] shrink-0 rounded-sm bg-brand" />
              <span className="min-w-0 flex-1 leading-[1.45]">
                <span className="block text-[13px] font-semibold text-ink">{session.title}</span>
                <span className="mt-[5px] block text-[11px] text-muted">{session.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-xs leading-[1.45] text-muted">
          Aucune séance n’est renseignée pour cette journée dans la maquette.
        </p>
      )}
      <Link href="/emploi-du-temps" className="mt-4 inline-block text-xs font-semibold text-brand">
        Voir la semaine complète →
      </Link>
    </section>
  );
}

function slotOfStart(start: string) {
  const slot = TIME_SLOTS.find((item) => item.start === start);
  return slot ? `S${slot.number}` : start;
}
