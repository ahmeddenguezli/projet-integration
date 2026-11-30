import assert from "node:assert/strict";
import test from "node:test";
import {
  canAssignExamProctors,
  canCreateExamType,
  examTypesForRole,
} from "../lib/exam-permissions";

test("professors and directors can create only continuous and practical assessments", () => {
  for (const role of ["PROFESSOR", "DIRECTOR"]) {
    assert.deepEqual(examTypesForRole(role), ["CONTRÔLE CONTINU", "EXAMEN TP"]);
    assert.equal(canCreateExamType(role, "CONTRÔLE CONTINU"), true);
    assert.equal(canCreateExamType(role, "EXAMEN TP"), true);
    assert.equal(canCreateExamType(role, "EXAMEN"), false);
    assert.equal(canCreateExamType(role, "DS"), false);
  }
});

test("only department heads can create formal exams and assign exam proctors", () => {
  assert.deepEqual(examTypesForRole("DEPARTMENT_HEAD"), [
    "CONTRÔLE CONTINU",
    "EXAMEN TP",
    "EXAMEN",
    "DS",
  ]);
  assert.equal(canCreateExamType("DEPARTMENT_HEAD", "EXAMEN"), true);
  assert.equal(canCreateExamType("DEPARTMENT_HEAD", "DS"), true);
  assert.equal(canAssignExamProctors("DEPARTMENT_HEAD"), true);
  assert.equal(canAssignExamProctors("PROFESSOR"), false);
  assert.equal(canAssignExamProctors("DIRECTOR"), false);
});
