import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import {
  SLOT_BREAK_MIN,
  SLOT_DURATION_MIN,
  TIME_SLOTS,
  getSlot,
  isExamDateAndSlotAllowed,
  isScheduleWeekdayAndSlotAllowed,
  isSlotInPast,
  isValidSlot,
  parseDateOnly,
  todayInInstitutionTimeZone,
  weekdayOf,
} from "../lib/time-slots";
import { zodFieldErrors } from "../lib/validation";

test("chaque créneau dure 1 h 30 avec 5 min de pause entre deux créneaux", () => {
  const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  for (const slot of TIME_SLOTS) {
    assert.equal(minutes(slot.end) - minutes(slot.start), SLOT_DURATION_MIN);
  }
  for (let index = 1; index < TIME_SLOTS.length; index += 1) {
    assert.equal(minutes(TIME_SLOTS[index].start) - minutes(TIME_SLOTS[index - 1].end), SLOT_BREAK_MIN);
  }
  assert.equal(TIME_SLOTS[0].code, "S1");
  assert.equal(TIME_SLOTS[1].start, "10:05");
  assert.equal(TIME_SLOTS[3].start, "13:15");
});

test("validation des numéros de créneau", () => {
  assert.equal(isValidSlot(1), true);
  assert.equal(isValidSlot(0), false);
  assert.equal(isValidSlot(TIME_SLOTS.length + 1), false);
  assert.equal(getSlot(99), undefined);
});

test("dates sans heure", () => {
  assert.equal(parseDateOnly("2027-02-30"), null);
  const date = parseDateOnly("2027-01-04");
  assert.ok(date);
  assert.equal(weekdayOf(date), 1);
});

test("les examens sont interdits le dimanche et le samedi à partir de S4", () => {
  for (const slot of [1, 2, 3]) {
    assert.equal(isExamDateAndSlotAllowed("2026-12-05", slot), true);
  }
  for (const slot of [4, 5, 6]) {
    assert.equal(isExamDateAndSlotAllowed("2026-12-05", slot), false);
    assert.equal(isExamDateAndSlotAllowed("2026-12-07", slot), true);
  }
  assert.equal(isExamDateAndSlotAllowed("2026-12-06", 1), false);
  assert.equal(isExamDateAndSlotAllowed("2026-12-05", 7), false);
});

test("les séances sont interdites le dimanche et le samedi à partir de S4", () => {
  for (const slot of [1, 2, 3]) {
    assert.equal(isScheduleWeekdayAndSlotAllowed(6, slot), true);
  }
  for (const slot of [4, 5, 6]) {
    assert.equal(isScheduleWeekdayAndSlotAllowed(6, slot), false);
    assert.equal(isScheduleWeekdayAndSlotAllowed(5, slot), true);
  }
  assert.equal(isScheduleWeekdayAndSlotAllowed(0, 1), false);
  assert.equal(isScheduleWeekdayAndSlotAllowed(7, 1), false);
  assert.equal(isScheduleWeekdayAndSlotAllowed(1, 7), false);
});

test("les créneaux déjà commencés aujourd'hui ne peuvent pas être planifiés", () => {
  const now = new Date("2026-12-04T21:00:00.000Z");
  assert.equal(todayInInstitutionTimeZone(now), "2026-12-04");
  assert.equal(isSlotInPast("2026-12-04", 1, now), true);
  assert.equal(isSlotInPast("2026-12-04", 6, now), true);
  assert.equal(isSlotInPast("2026-12-05", 1, now), false);
  assert.equal(isSlotInPast("2026-12-03", 6, now), true);
  assert.equal(isSlotInPast("2026-12-04", 2, new Date("2026-12-04T09:00:00.000Z")), false);
  assert.equal(isSlotInPast("2026-12-04", 2, new Date("2026-12-04T09:06:00.000Z")), true);
});

test("les erreurs zod sont rattachées au champ fautif", () => {
  const schema = z.object({ title: z.string().min(3), credits: z.number().min(1) });
  const result = schema.safeParse({ title: "a", credits: 0 });
  assert.equal(result.success, false);
  if (!result.success) {
    const fields = zodFieldErrors(result.error);
    assert.deepEqual(Object.keys(fields).sort(), ["credits", "title"]);
  }
});
