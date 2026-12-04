import { Role } from "@prisma/client";

type ContentActor = {
  user: { id: string; role: Role; departmentId: string | null };
};

type CreatedContent = {
  createdById: string | null;
  departmentId: string | null;
};

export function canManageCreatedContent(actor: ContentActor, content: CreatedContent) {
  if (actor.user.role === Role.DIRECTOR) return true;
  if (actor.user.role === Role.DEPARTMENT_HEAD) {
    return actor.user.departmentId !== null && actor.user.departmentId === content.departmentId;
  }
  return actor.user.id === content.createdById;
}
