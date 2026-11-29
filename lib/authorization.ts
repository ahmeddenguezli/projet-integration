import { Role, type Prisma } from "@prisma/client";
import { ApiError } from "@/lib/api-response";
import type { AuthenticatedSession } from "@/lib/auth";

const noDepartmentId = "00000000-0000-0000-0000-000000000000";
type Principal = {
  user: Pick<AuthenticatedSession["user"], "id" | "role" | "departmentId">;
};

export function requireRoles(session: Principal, ...roles: Role[]) {
  if (!roles.includes(session.user.role)) {
    throw new ApiError(403, "Vous n’avez pas les droits nécessaires pour cette opération.");
  }
}

export function userDepartmentId(session: Principal) {
  return session.user.departmentId ?? noDepartmentId;
}

export function assertDepartmentScope(session: Principal, departmentId: string) {
  if (session.user.role === Role.DIRECTOR) return;
  if (
    session.user.role !== Role.DEPARTMENT_HEAD ||
    session.user.departmentId !== departmentId
  ) {
    throw new ApiError(403, "Ce département ne relève pas de votre périmètre.");
  }
}

export function courseScope(session: Principal): Prisma.CourseWhereInput {
  switch (session.user.role) {
    case Role.STUDENT:
      return { enrollments: { some: { studentId: session.user.id } } };
    case Role.PROFESSOR:
      return { assignments: { some: { professorId: session.user.id } } };
    case Role.DEPARTMENT_HEAD:
      return { departmentId: userDepartmentId(session) };
    case Role.DIRECTOR:
      return {};
  }
}

export function departmentScope(session: Principal): Prisma.DepartmentWhereInput {
  return session.user.role === Role.DIRECTOR
    ? {}
    : { id: userDepartmentId(session) };
}

export function requestScope(session: Principal): Prisma.OnlineRequestWhereInput {
  switch (session.user.role) {
    case Role.STUDENT:
    case Role.PROFESSOR:
      return { ownerId: session.user.id };
    case Role.DEPARTMENT_HEAD:
      return { departmentId: userDepartmentId(session) };
    case Role.DIRECTOR:
      return {};
  }
}

export function documentScope(session: Principal): Prisma.DocumentWhereInput {
  switch (session.user.role) {
    case Role.STUDENT:
      return { ownerId: session.user.id };
    case Role.PROFESSOR:
      return { ownerId: session.user.id };
    case Role.DEPARTMENT_HEAD:
      return { owner: { departmentId: userDepartmentId(session) } };
    case Role.DIRECTOR:
      return {};
  }
}
