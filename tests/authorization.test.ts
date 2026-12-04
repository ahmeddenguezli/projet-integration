import assert from "node:assert/strict";
import test from "node:test";
import { Role } from "@prisma/client";
import { ApiError } from "../lib/api-response";
import {
  assertDepartmentScope,
  canCreateAccountRole,
  canManageUser,
  courseScope,
} from "../lib/authorization";
import { canManageCreatedContent } from "../lib/creator-permissions";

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

test("account creation cannot escalate roles", () => {
  assert.equal(canCreateAccountRole(Role.DIRECTOR, Role.DEPARTMENT_HEAD), true);
  assert.equal(canCreateAccountRole(Role.DIRECTOR, Role.DIRECTOR), false);
  assert.equal(canCreateAccountRole(Role.DEPARTMENT_HEAD, Role.STUDENT), true);
  assert.equal(canCreateAccountRole(Role.DEPARTMENT_HEAD, Role.DEPARTMENT_HEAD), false);
  assert.equal(canCreateAccountRole(Role.PROFESSOR, Role.STUDENT), false);
});

test("account management is department-scoped and protects self and director accounts", () => {
  const head = principal(Role.DEPARTMENT_HEAD, "head-id", departmentId);
  assert.equal(
    canManageUser(head, { id: "student-id", role: Role.STUDENT, departmentId }),
    true,
  );
  assert.equal(
    canManageUser(head, { id: "other-student", role: Role.STUDENT, departmentId: "other-department" }),
    false,
  );
  assert.equal(
    canManageUser(head, { id: "other-head", role: Role.DEPARTMENT_HEAD, departmentId }),
    false,
  );
  assert.equal(
    canManageUser(head, { id: "head-id", role: Role.DEPARTMENT_HEAD, departmentId }),
    false,
  );
  assert.equal(
    canManageUser(principal(Role.DIRECTOR, "director-id", null), {
      id: "other-director",
      role: Role.DIRECTOR,
      departmentId: null,
    }),
    false,
  );
});

test("creator content is manageable by its creator or scoped academic managers", () => {
  const content = { createdById: "prof-id", departmentId };
  assert.equal(canManageCreatedContent(principal(Role.PROFESSOR, "prof-id", departmentId), content), true);
  assert.equal(canManageCreatedContent(principal(Role.PROFESSOR, "other-prof-id", departmentId), content), false);
  assert.equal(canManageCreatedContent(principal(Role.DEPARTMENT_HEAD, "head-id", departmentId), content), true);
  assert.equal(
    canManageCreatedContent(principal(Role.DEPARTMENT_HEAD, "other-head-id", "other-department"), content),
    false,
  );
  assert.equal(canManageCreatedContent(principal(Role.DIRECTOR, "director-id", null), content), true);
  assert.equal(
    canManageCreatedContent(principal(Role.PROFESSOR, "prof-id", departmentId), {
      createdById: null,
      departmentId,
    }),
    false,
  );
});
