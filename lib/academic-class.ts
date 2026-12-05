import { Role, type Prisma } from "@prisma/client";
import { fieldError } from "@/lib/api-response";

export const MAX_CLASS_CAPACITY = 30;
export const DEFAULT_CLASS_GROUP_CODES = ["GRP 1", "GRP 2"] as const;

export async function lockAcademicClass(
  transaction: Prisma.TransactionClient,
  classId: string,
) {
  await transaction.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "AcademicClass" WHERE "id" = ${classId}::uuid FOR UPDATE
  `;
}

export async function assertClassHasAvailableSeat(
  transaction: Prisma.TransactionClient,
  classId: string,
) {
  await lockAcademicClass(transaction, classId);
  const academicClass = await transaction.academicClass.findUnique({
    where: { id: classId },
    select: { capacity: true },
  });
  if (!academicClass) throw fieldError(400, "academicClassId", "Cette classe n’existe plus.");
  const studentCount = await transaction.user.count({
    where: { academicClassId: classId, role: Role.STUDENT },
  });
  if (studentCount >= academicClass.capacity) {
    throw fieldError(
      400,
      "academicClassId",
      `Cette classe est complète (${studentCount}/${academicClass.capacity}). Choisissez une autre classe.`,
    );
  }
}
