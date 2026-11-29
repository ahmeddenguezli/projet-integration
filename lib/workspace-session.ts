import { Role } from "@prisma/client";
import type { Account } from "@/lib/portal";
import { workspaces, type WorkspaceDefinition, type WorkspaceRole } from "@/lib/workspaces";

const roleByDatabaseRole: Record<Role, WorkspaceRole> = {
  [Role.STUDENT]: "student",
  [Role.PROFESSOR]: "professor",
  [Role.DEPARTMENT_HEAD]: "department",
  [Role.DIRECTOR]: "director",
};

export type SessionUserForWorkspace = {
  name: string;
  role: Role;
  department: { name: string } | null;
};

export function workspaceRoleForDatabaseRole(role: Role) {
  return roleByDatabaseRole[role];
}

export function workspaceForSessionUser(user: SessionUserForWorkspace): WorkspaceDefinition {
  const role = roleByDatabaseRole[user.role];
  const source = workspaces[role];
  const nameParts = user.name.trim().split(/\s+/);
  const account: Account = {
    ...source.account,
    name: user.name,
    initials: nameParts.slice(0, 2).map((part) => part[0]?.toLocaleUpperCase("fr") ?? "").join(""),
    campus: user.department?.name ?? "ISET de Radès",
  };

  return {
    ...source,
    account,
    stats: [],
    priorities: [],
  };
}

export function dashboardHrefForRole(role: Role) {
  const workspace = workspaces[roleByDatabaseRole[role]];
  return workspace.segment ? `/${workspace.segment}` : "/";
}
