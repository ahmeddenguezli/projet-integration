import { Role, type Prisma } from "@prisma/client";
import { ApiError } from "@/lib/api-response";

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

export async function notifyEnrolledStudentsInClass(
  store: Pick<Prisma.TransactionClient, "academicClass" | "notification" | "user">,
  input: {
    classId: string;
    courseId: string;
    title: string;
    body: string;
    href: string;
  },
) {
  const academicClass = await store.academicClass.findUnique({
    where: { id: input.classId },
    select: { academicYearId: true },
  });
  if (!academicClass) throw new ApiError(404, "La classe associée à cet examen n’existe plus.");

  const students = await store.user.findMany({
    where: {
      role: Role.STUDENT,
      isActive: true,
      academicClassId: input.classId,
      enrollments: {
        some: { courseId: input.courseId, academicYearId: academicClass.academicYearId },
      },
    },
    select: { id: true },
  });
  if (!students.length) return 0;

  const result = await store.notification.createMany({
    data: students.map(({ id }) => ({
      userId: id,
      title: input.title,
      body: input.body,
      href: input.href,
    })),
  });
  return result.count;
}
