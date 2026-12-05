import { Role, type Prisma } from "@prisma/client";
import { ApiError } from "@/lib/api-response";

type NotificationStore = Pick<Prisma.TransactionClient, "notification">;
type UserNotificationStore = NotificationStore & Pick<Prisma.TransactionClient, "user">;
type DepartmentNotificationStore = NotificationStore &
  Pick<Prisma.TransactionClient, "department" | "user">;
type StudentAudienceStore = UserNotificationStore & Pick<Prisma.TransactionClient, "academicClass">;

export async function createUserNotification(
  store: NotificationStore,
  userId: string,
  title: string,
  body: string,
  href: string,
) {
  return store.notification.create({
    data: { userId, title, body, href },
  });
}

export async function notifyDepartmentHead(
  store: DepartmentNotificationStore,
  departmentId: string,
  title: string,
  body: string,
  href: string,
) {
  const department = await store.department.findUnique({
    where: { id: departmentId },
    select: { headId: true },
  });
  const headId =
    department?.headId ??
    (
      await store.user.findFirst({
        where: { departmentId, role: Role.DEPARTMENT_HEAD },
        select: { id: true },
        orderBy: { createdAt: "asc" },
      })
    )?.id;

  if (!headId) return null;
  return createUserNotification(store, headId, title, body, href);
}

export async function getActiveStudentIdsInClass(
  store: StudentAudienceStore,
  input: {
    classId: string;
    groupId?: string | null;
  },
) {
  const academicClass = await store.academicClass.findUnique({
    where: { id: input.classId },
    select: { id: true },
  });
  if (!academicClass) throw new ApiError(404, "La classe associée n’existe plus.");

  const students = await store.user.findMany({
    where: {
      role: Role.STUDENT,
      isActive: true,
      academicClassId: input.classId,
      ...(input.groupId ? { groupId: input.groupId } : {}),
    },
    select: { id: true },
  });
  return students.map(({ id }) => id);
}

export async function notifyUsers(
  store: NotificationStore,
  input: {
    userIds: string[];
    title: string;
    body: string;
    href: string;
  },
) {
  const userIds = [...new Set(input.userIds)];
  if (!userIds.length) return 0;
  const result = await store.notification.createMany({
    data: userIds.map((userId) => ({
      userId,
      title: input.title,
      body: input.body,
      href: input.href,
    })),
  });
  return result.count;
}

export async function notifyStudentsInClass(
  store: StudentAudienceStore,
  input: {
    classId: string;
    groupId?: string | null;
    title: string;
    body: string;
    href: string;
  },
) {
  const userIds = await getActiveStudentIdsInClass(store, input);
  return notifyUsers(store, { ...input, userIds });
}

export async function notifyAnnouncementAudience(
  store: UserNotificationStore,
  input: {
    departmentId: string | null;
    targetRole: Role | null;
    excludeUserId: string;
    title: string;
    body: string;
    href: string;
  },
) {
  const recipients = await store.user.findMany({
    where: {
      isActive: true,
      ...(input.targetRole ? { role: input.targetRole } : {}),
      ...(input.departmentId
        ? { OR: [{ departmentId: input.departmentId }, { role: Role.DIRECTOR }] }
        : {}),
      id: { not: input.excludeUserId },
    },
    select: { id: true },
  });
  return notifyUsers(store, { ...input, userIds: recipients.map(({ id }) => id) });
}
