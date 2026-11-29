import { Role } from "@prisma/client";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse, jsonNotAuthenticated } from "@/lib/api-response";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

const departmentSchema = z.object({
  name: z.string().trim().min(3).max(160),
  code: z.string().trim().min(2).max(20).regex(/^[A-Za-z0-9-]+$/),
  description: z.string().trim().max(2000).optional(),
  headId: z.string().uuid().nullable().optional(),
});

const updateSchema = departmentSchema.extend({ id: z.string().uuid() });

async function directorSession() {
  const session = await getCurrentSession();
  if (!session) return { response: jsonNotAuthenticated() } as const;
  if (session.user.role !== Role.DIRECTOR) {
    throw new ApiError(403, "La gestion des départements est réservée à la direction.");
  }
  return { session } as const;
}

export async function GET() {
  try {
    const auth = await directorSession();
    if ("response" in auth) return auth.response;
    const [departments, availableHeads] = await Promise.all([
      prisma.department.findMany({
        include: {
          head: { select: { id: true, name: true, email: true, isActive: true } },
          _count: { select: { members: true, courses: true, specialties: true } },
        },
        orderBy: { name: "asc" },
      }),
      prisma.user.findMany({
        where: {
          role: Role.DEPARTMENT_HEAD,
          isActive: true,
          headedDepartment: null,
        },
        select: { id: true, name: true, email: true, departmentId: true },
        orderBy: { name: "asc" },
      }),
    ]);
    return NextResponse.json({ records: departments, availableHeads });
  } catch (error) {
    unstable_rethrow(error);
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await directorSession();
    if ("response" in auth) return auth.response;
    const raw = await request.json().catch(() => null);
    const parsed = departmentSchema.safeParse(raw);
    if (!parsed.success) throw new ApiError(400, "Les informations du département sont invalides.");
    if (parsed.data.headId) throw new ApiError(400, "Créez d’abord le département, puis affectez son chef.");
    const department = await prisma.$transaction(async (transaction) => {
      const created = await transaction.department.create({
        data: {
          name: parsed.data.name,
          code: parsed.data.code.toLocaleUpperCase("en-US"),
          description: parsed.data.description || null,
        },
        select: { id: true, name: true, code: true },
      });
      await transaction.auditLog.create({
        data: {
          actorId: auth.session.user.id,
          action: "DEPARTMENT_CREATED",
          resource: "DEPARTMENT",
          entityId: created.id,
          metadata: { name: created.name, code: created.code },
        },
      });
      return created;
    });
    return NextResponse.json({ department }, { status: 201 });
  } catch (error) {
    unstable_rethrow(error);
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await directorSession();
    if ("response" in auth) return auth.response;
    const raw = await request.json().catch(() => null);
    const parsed = updateSchema.safeParse(raw);
    if (!parsed.success) throw new ApiError(400, "Les informations du département sont invalides.");
    const { id, ...data } = parsed.data;

    const updated = await prisma.$transaction(async (transaction) => {
      const previous = await transaction.department.findUnique({
        where: { id },
        select: { id: true, headId: true, name: true },
      });
      if (!previous) throw new ApiError(404, "Département introuvable.");

      const nextHeadId = data.headId === undefined ? previous.headId : data.headId;
      if (nextHeadId) {
        const head = await transaction.user.findUnique({
          where: { id: nextHeadId },
          select: { id: true, name: true, role: true, departmentId: true, isActive: true },
        });
        if (
          !head ||
          (nextHeadId !== previous.headId && !head.isActive) ||
          (head.role !== Role.DEPARTMENT_HEAD && head.role !== Role.PROFESSOR)
        ) {
          throw new ApiError(400, "Le responsable doit être un compte enseignant actif.");
        }
        if (head.departmentId && head.departmentId !== id) {
          throw new ApiError(400, "Le responsable appartient déjà à un autre département.");
        }
        const otherAssignment = await transaction.department.findFirst({
          where: { headId: nextHeadId, id: { not: id } },
          select: { name: true },
        });
        if (otherAssignment) throw new ApiError(409, `Ce compte dirige déjà le département ${otherAssignment.name}.`);
      }

      if (previous.headId && previous.headId !== nextHeadId) {
        await transaction.user.updateMany({
          where: { id: previous.headId, role: Role.DEPARTMENT_HEAD },
          data: { role: Role.PROFESSOR },
        });
      }
      if (nextHeadId) {
        await transaction.user.update({
          where: { id: nextHeadId },
          data: { role: Role.DEPARTMENT_HEAD, departmentId: id },
        });
      }

      const department = await transaction.department.update({
        where: { id },
        data: {
          name: data.name,
          code: data.code.toLocaleUpperCase("en-US"),
          description: data.description || null,
          headId: nextHeadId,
        },
        include: {
          head: { select: { id: true, name: true, email: true, isActive: true } },
          _count: { select: { members: true, courses: true, specialties: true } },
        },
      });
      await transaction.auditLog.create({
        data: {
          actorId: auth.session.user.id,
          action: previous.headId !== nextHeadId ? "DEPARTMENT_UPDATED_HEAD" : "DEPARTMENT_UPDATED",
          resource: "DEPARTMENT",
          entityId: id,
          metadata: { name: department.name, code: department.code, headId: nextHeadId },
        },
      });
      if (previous.headId !== nextHeadId) {
        if (previous.headId) {
          await transaction.auditLog.create({
            data: {
              actorId: auth.session.user.id,
              action: "ACCOUNT_ROLE_UPDATED",
              resource: "USER",
              entityId: previous.headId,
              metadata: { role: Role.PROFESSOR, departmentId: id },
            },
          });
        }
        if (nextHeadId) {
          await transaction.auditLog.create({
            data: {
              actorId: auth.session.user.id,
              action: "ACCOUNT_ROLE_UPDATED",
              resource: "USER",
              entityId: nextHeadId,
              metadata: { role: Role.DEPARTMENT_HEAD, departmentId: id },
            },
          });
        }
      }
      return department;
    });
    return NextResponse.json({ department: updated });
  } catch (error) {
    unstable_rethrow(error);
    return apiErrorResponse(error);
  }
}
