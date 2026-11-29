import { Role, type Prisma } from "@prisma/client";

type NotificationStore = Pick<Prisma.TransactionClient, "notification">;
type DepartmentNotificationStore = NotificationStore &
  Pick<Prisma.TransactionClient, "department" | "user">;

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
