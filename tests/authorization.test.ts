import assert from "node:assert/strict";
import test from "node:test";
import { Role } from "@prisma/client";
import { ApiError } from "../lib/api-response";
import { assertDepartmentScope, courseScope } from "../lib/authorization";

const departmentId = "11111111-1111-4111-8111-111111111111";

function principal(role: Role, id: string, scopedDepartmentId: string | null) {
  return { user: { id, role, departmentId: scopedDepartmentId } };
}

test("course reads are scoped to the signed-in student's own enrollments", () => {
  const student = principal(Role.STUDENT, "student-id", departmentId);

  assert.deepEqual(courseScope(student), {
    enrollments: { some: { studentId: "student-id" } },
  });
});

test("professors and department heads receive only their assigned scope", () => {
  assert.deepEqual(courseScope(principal(Role.PROFESSOR, "prof-id", departmentId)), {
    assignments: { some: { professorId: "prof-id" } },
  });
  assert.deepEqual(courseScope(principal(Role.DEPARTMENT_HEAD, "head-id", departmentId)), {
    departmentId,
  });
});

test("only directors can access institution-wide department data", () => {
  assert.deepEqual(courseScope(principal(Role.DIRECTOR, "director-id", null)), {});
  assert.doesNotThrow(() => assertDepartmentScope(principal(Role.DIRECTOR, "director-id", null), departmentId));
  assert.doesNotThrow(() => assertDepartmentScope(principal(Role.DEPARTMENT_HEAD, "head-id", departmentId), departmentId));
  assert.throws(
    () => assertDepartmentScope(principal(Role.DEPARTMENT_HEAD, "head-id", departmentId), "22222222-2222-4222-8222-222222222222"),
    (error: unknown) => error instanceof ApiError && error.status === 403,
  );
  assert.throws(
    () => assertDepartmentScope(principal(Role.STUDENT, "student-id", departmentId), departmentId),
    (error: unknown) => error instanceof ApiError && error.status === 403,
  );
});
