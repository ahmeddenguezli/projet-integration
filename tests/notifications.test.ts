import assert from "node:assert/strict";
import test from "node:test";
import { Role, type Prisma } from "@prisma/client";
import {
  notifyAnnouncementAudience,
  notifyStudentsInClass,
} from "../lib/notifications";

test("class notifications target active students in that class and group without course enrollment", async () => {
  let userWhere: Prisma.UserWhereInput | undefined;
  const notifications: Array<{ userId: string; title: string; body: string; href: string }> = [];
  const store = {
    academicClass: {
      findUnique: async ({ where }: { where: { id: string } }) => ({ id: where.id }),
    },
    user: {
      findMany: async ({ where }: { where: Prisma.UserWhereInput }) => {
        userWhere = where;
        return [{ id: "student-1" }, { id: "student-without-course-enrollment" }, { id: "student-1" }];
      },
    },
    notification: {
      createMany: async ({
        data,
      }: {
        data: Array<{ userId: string; title: string; body: string; href: string }>;
      }) => {
        notifications.push(...data);
        return { count: data.length };
      },
    },
  } as unknown as Parameters<typeof notifyStudentsInClass>[0];

  const count = await notifyStudentsInClass(store, {
    classId: "class-1",
    groupId: "group-1",
    title: "Nouvel examen planifié",
    body: "Examen · DSI 3.1",
    href: "/examens",
  });

  assert.equal(count, 2);
  assert.deepEqual(userWhere, {
    role: Role.STUDENT,
    isActive: true,
    academicClassId: "class-1",
    groupId: "group-1",
  });
  assert.equal("enrollments" in (userWhere ?? {}), false);
  assert.deepEqual(notifications.map(({ userId }) => userId), [
    "student-1",
    "student-without-course-enrollment",
  ]);
});

test("announcement notifications use the same department visibility scope and exclude the author", async () => {
  let userWhere: Prisma.UserWhereInput | undefined;
  const notifications: Array<{ userId: string }> = [];
  const store = {
    user: {
      findMany: async ({ where }: { where: Prisma.UserWhereInput }) => {
        userWhere = where;
        return [{ id: "department-student" }, { id: "department-director" }];
      },
    },
    notification: {
      createMany: async ({ data }: { data: Array<{ userId: string }> }) => {
        notifications.push(...data);
        return { count: data.length };
      },
    },
  } as unknown as Parameters<typeof notifyAnnouncementAudience>[0];

  await notifyAnnouncementAudience(store, {
    departmentId: "department-1",
    targetRole: null,
    excludeUserId: "author-1",
    title: "Nouvelle annonce",
    body: "Annonce de département",
    href: "/annonces",
  });

  assert.deepEqual(userWhere, {
    isActive: true,
    OR: [{ departmentId: "department-1" }, { role: Role.DIRECTOR }],
    id: { not: "author-1" },
  });
  assert.deepEqual(notifications.map(({ userId }) => userId), [
    "department-student",
    "department-director",
  ]);
});
