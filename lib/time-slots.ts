/**
 * Créneaux horaires de l'établissement.
 *
 * Chaque créneau dure 1 h 30 et deux créneaux consécutifs sont séparés par une
 * pause de 5 minutes : S1 08:30–10:00, S2 10:05–11:35, S3 11:40–13:10, etc.
 * Les séances de l'emploi du temps et les examens/devoirs ne stockent que le
 * numéro du créneau ; les heures sont toujours dérivées d'ici.
 */
export const SLOT_DURATION_MIN = 90;
export const SLOT_BREAK_MIN = 5;
export const FIRST_SLOT_START_MIN = 8 * 60 + 30;
export const SLOT_COUNT = 6;

export type TimeSlot = {
  number: number;
  code: string;
  start: string;
  end: string;
  label: string;
};

function formatMinutes(total: number) {
  const hours = Math.floor(total / 60).toString().padStart(2, "0");
  const minutes = (total % 60).toString().padStart(2, "0");
  return `${hours}:${minutes}`;
}

export const TIME_SLOTS: readonly TimeSlot[] = Array.from({ length: SLOT_COUNT }, (_, index) => {
  const startMin = FIRST_SLOT_START_MIN + index * (SLOT_DURATION_MIN + SLOT_BREAK_MIN);
  const start = formatMinutes(startMin);
  const end = formatMinutes(startMin + SLOT_DURATION_MIN);
  const code = `S${index + 1}`;
  return { number: index + 1, code, start, end, label: `${code} · ${start}–${end}` };
});

export function isValidSlot(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= SLOT_COUNT;
}

export function getSlot(slot: number): TimeSlot | undefined {
  return TIME_SLOTS[slot - 1];
}

function institutionDateTime(now: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Tunis",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map(({ type, value }) => [type, value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export function todayInInstitutionTimeZone(now = new Date()) {
  return institutionDateTime(now).date;
}

export function isSlotInPast(examDate: string, slot: number, now = new Date()) {
  const start = getSlot(slot)?.start;
  if (!start) throw new RangeError(`Invalid time slot: ${slot}`);

  const current = institutionDateTime(now);
  if (examDate < current.date) return true;
  if (examDate > current.date) return false;

  const startMinutes = Number(start.slice(0, 2)) * 60 + Number(start.slice(3));
  return startMinutes <= current.minutes;
}

export function slotCode(slot: number) {
  return getSlot(slot)?.code ?? `S${slot}`;
}

/** « S2 · 10:05–11:35 » */
export function slotLabel(slot: number) {
  return getSlot(slot)?.label ?? slotCode(slot);
}

/** « 10:05–11:35 » */
export function slotRange(slot: number) {
  const found = getSlot(slot);
  return found ? `${found.start}–${found.end}` : "";
}

/** Lit une date « AAAA-MM-JJ » (colonne @db.Date) ; null si le format ou le jour est invalide. */
export function parseDateOnly(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

/** Jour de la semaine d'une date sans heure : 0 = dimanche … 6 = samedi (comme ScheduleEntry.weekday). */
export function weekdayOf(date: Date) {
  return date.getUTCDay();
}

export function isExamDateAndSlotAllowed(date: string, slot: number) {
  const parsedDate = parseDateOnly(date);
  if (!parsedDate || !isValidSlot(slot)) return false;
  const weekday = weekdayOf(parsedDate);
  return weekday !== 0 && !(weekday === 6 && slot >= 4);
}

export function isScheduleWeekdayAndSlotAllowed(weekday: number, slot: number) {
  return Number.isInteger(weekday) &&
    weekday >= 1 &&
    weekday <= 6 &&
    isValidSlot(slot) &&
    !(weekday === 6 && slot >= 4);
}
