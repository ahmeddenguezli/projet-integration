import { Role, type Prisma } from "@prisma/client";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  auditCredentialDeliveryFailure,
  createManagedAccount,
  deliverTemporaryCredential,
  generateTemporaryPassword,
  type ManagedAccountInput,
} from "@/lib/account-management";
import { ApiError, apiErrorResponse, jsonNotAuthenticated } from "@/lib/api-response";
import { canManageUser } from "@/lib/authorization";
import { getCurrentSession, type AuthenticatedSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/password";

const userInputSchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(320).optional().or(z.literal("")),
  role: z.nativeEnum(Role),
  departmentId: z.string().uuid().optional(),
  studentNumber: z.string().trim().max(40).optional(),
  staffNumber: z.string().trim().max(40).optional(),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(500).optional(),
  program: z.string().trim().max(160).optional(),
  academicClassId: z.string().uuid().optional(),
  specialtyId: z.string().uuid().optional(),
  groupId: z.string().uuid().optional(),
  courseCodes: z.array(z.string().trim().min(1).max(30)).max(100).optional(),
});

const mutationSchema = z.object({
  id: z.string().uuid(),
  action: z.enum(["ACTIVATE", "DEACTIVATE", "RESET_PASSWORD"]).optional(),
  name: z.string().trim().min(2).max(160).optional(),
  email: z.string().trim().email().max(320).optional(),
  departmentId: z.string().uuid().nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  program: z.string().trim().max(160).nullable().optional(),
  academicClassId: z.string().uuid().nullable().optional(),
  specialtyId: z.string().uuid().nullable().optional(),
  groupId: z.string().uuid().nullable().optional(),
  courseIds: z.array(z.string().uuid()).max(200).optional(),
}).refine((value) => value.action || Object.keys(value).some((key) => key !== "id"));

function assertManager(session: AuthenticatedSession) {
  if (session.user.role !== Role.DIRECTOR && session.user.role !== Role.DEPARTMENT_HEAD) {
    throw new ApiError(403, "La gestion des comptes est réservée à la direction et aux chefs de département.");
  }
  if (session.user.role === Role.DEPARTMENT_HEAD && !session.user.departmentId) {
    throw new ApiError(403, "Votre compte de responsable n’est rattaché à aucun département.");
  }
}

function assertTargetScope(session: AuthenticatedSession, target: { role: Role; departmentId: string | null; id: string }) {
  if (canManageUser({ user: session.user }, target)) return;
  if (session.user.role === Role.DEPARTMENT_HEAD) {
    throw new ApiError(404, "Compte introuvable dans votre département.");
  }
  throw new ApiError(403, "Ce compte ne peut pas être modifié depuis cette page.");
}

async function deliverOrReturnCredential(
  input: {
    id: string;
    email: string;
    name: string;
    password: string;
    departmentName: string;
  },
  actorId: string,
) {
  try {
    const sent = await deliverTemporaryCredential(input);
    return sent
      ? { credentialDelivery: "sent" as const }
      : { credentialDelivery: "displayed" as const, temporaryPassword: input.password };
  } catch {
    await auditCredentialDeliveryFailure({ id: input.id }, actorId);
    return {
      credentialDelivery: "failed" as const,
      temporaryPassword: input.password,
      deliveryNotice: "L’e-mail n’a pas pu être envoyé. Transmettez ce mot de passe temporaire par un canal sécurisé.",
    };
  }
}

export async function GET(request: Request) {
  try {
    const session = await getCurrentSession();
    if (!session) return jsonNotAuthenticated();
    assertManager(session);

    const params = new URL(request.url).searchParams;
    const requestedPage = Number.parseInt(params.get("page") ?? "", 10);
    const requestedPageSize = Number.parseInt(params.get("pageSize") ?? "", 10);
    const page = Number.isFinite(requestedPage) ? Math.max(1, requestedPage) : 1;
    const pageSize = Number.isFinite(requestedPageSize) ? Math.min(50, Math.max(5, requestedPageSize)) : 10;
    const term = params.get("q")?.trim().slice(0, 100) ?? "";
    const requestedRole = params.get("role");
    if (requestedRole && !Object.values(Role).includes(requestedRole as Role)) {
      throw new ApiError(400, "Le rôle sélectionné est invalide.");
    }
    const role = requestedRole as Role | null;
    const requestedDepartmentId = params.get("departmentId") || undefined;
    if (requestedDepartmentId && !z.string().uuid().safeParse(requestedDepartmentId).success) {
      throw new ApiError(400, "Le département sélectionné est invalide.");
    }
    const departmentId = session.user.role === Role.DEPARTMENT_HEAD
      ? session.user.departmentId ?? undefined
      : params.get("departmentId") || undefined;
    const where: Prisma.UserWhereInput = {
      ...(role ? { role } : {}),
      ...(departmentId ? { departmentId } : {}),
      ...(term
        ? {
            OR: [
              { name: { contains: term, mode: "insensitive" } },
              { email: { contains: term, mode: "insensitive" } },
              { studentNumber: { contains: term, mode: "insensitive" } },
              { staffNumber: { contains: term, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [total, users, departments, classes, specialties, courses] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
          departmentId: true,
          department: { select: { name: true } },
          studentNumber: true,
          staffNumber: true,
          phone: true,
          address: true,
          program: true,
          yearLevel: true,
          academicClassId: true,
          specialtyId: true,
          groupId: true,
          academicClass: { select: { code: true } },
          specialty: { select: { name: true } },
          studentGroup: { select: { code: true } },
          courseAssignments: { select: { courseId: true, course: { select: { code: true } } } },
          createdAt: true,
        },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.department.findMany({
        where: session.user.role === Role.DEPARTMENT_HEAD
          ? { id: session.user.departmentId ?? undefined }
          : {},
        select: { id: true, name: true, code: true },
        orderBy: { name: "asc" },
      }),
      prisma.academicClass.findMany({
        where: {
          specialty: {
            departmentId: session.user.role === Role.DEPARTMENT_HEAD ? session.user.departmentId ?? undefined : undefined,
          },
        },
        select: {
          id: true,
          code: true,
          yearLevel: true,
          specialtyId: true,
          specialty: { select: { name: true, departmentId: true } },
          academicYear: { select: { label: true, isCurrent: true } },
          groups: { select: { id: true, code: true } },
        },
        orderBy: [{ yearLevel: "asc" }, { code: "asc" }],
      }),
      prisma.specialty.findMany({
        where: {
          departmentId: session.user.role === Role.DEPARTMENT_HEAD ? session.user.departmentId ?? undefined : undefined,
        },
        select: { id: true, code: true, name: true, departmentId: true },
        orderBy: { name: "asc" },
      }),
      prisma.course.findMany({
        where: {
          departmentId: session.user.role === Role.DEPARTMENT_HEAD ? session.user.departmentId ?? undefined : undefined,
        },
        select: { id: true, code: true, title: true, departmentId: true },
        orderBy: { title: "asc" },
      }),
    ]);

    return NextResponse.json({
      records: users.map((user) => {
        const canManage = canManageUser({ user: session.user }, user);
        return { ...user, canManage };
      }),
      total,
      page,
      pageSize,
      pageCount: Math.max(1, Math.ceil(total / pageSize)),
      departments,
      classes,
      specialties,
      courses,
      emailDomain: process.env.INSTITUTIONAL_EMAIL_DOMAIN ?? "iset.rnu.tn",
    });
  } catch (error) {
    unstable_rethrow(error);
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getCurrentSession();
    if (!session) return jsonNotAuthenticated();
    assertManager(session);

    const raw = await request.json().catch(() => null);
    const parsed = userInputSchema.safeParse(raw);
    if (!parsed.success) throw new ApiError(400, "Les informations du compte sont invalides.");
    const input: ManagedAccountInput = {
      ...parsed.data,
      email: parsed.data.email || undefined,
      ...(session.user.role === Role.DEPARTMENT_HEAD
        ? { departmentId: session.user.departmentId ?? undefined }
        : {}),
    };

    const created = await prisma.$transaction((transaction) =>
      createManagedAccount(transaction, session.user, input),
    );
    const credential = await deliverOrReturnCredential({
      id: created.user.id,
      email: created.user.email,
      name: created.user.name,
      password: created.temporaryPassword,
      departmentName: created.departmentName,
    }, session.user.id);

    return NextResponse.json({
      user: created.user,
      ...credential,
    }, { status: 201 });
  } catch (error) {
    unstable_rethrow(error);
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getCurrentSession();
    if (!session) return jsonNotAuthenticated();
    assertManager(session);

    const raw = await request.json().catch(() => null);
    const parsed = mutationSchema.safeParse(raw);
    if (!parsed.success) throw new ApiError(400, "Les informations de mise à jour sont invalides.");
    const data = parsed.data;
    const target = await prisma.user.findUnique({
      where: { id: data.id },
      select: {
        id: true,
        role: true,
        departmentId: true,
        email: true,
        isActive: true,
        name: true,
        academicClassId: true,
        specialtyId: true,
        groupId: true,
      },
    });
    if (!target) throw new ApiError(404, "Compte introuvable.");
    assertTargetScope(session, target);

    if (data.action) {
      if (data.action === "RESET_PASSWORD") {
        const temporaryPassword = generateTemporaryPassword();
        await prisma.$transaction([
          prisma.user.update({
            where: { id: target.id },
            data: { passwordHash: await hashPassword(temporaryPassword), mustChangePassword: true },
          }),
          prisma.session.deleteMany({ where: { userId: target.id } }),
          prisma.auditLog.create({
            data: {
              actorId: session.user.id,
              action: "PASSWORD_RESET",
              resource: "USER",
              entityId: target.id,
            },
          }),
        ]);
        const department = target.departmentId
          ? await prisma.department.findUnique({ where: { id: target.departmentId }, select: { name: true } })
          : null;
        const credential = await deliverOrReturnCredential({
          id: target.id,
          email: target.email,
          name: target.name,
          password: temporaryPassword,
          departmentName: department?.name ?? "ISET de Radès",
        }, session.user.id);
        return NextResponse.json(credential);
      }

      const active = data.action === "ACTIVATE";
      await prisma.$transaction(async (transaction) => {
        if (target.role === Role.DEPARTMENT_HEAD && target.departmentId) {
          if (active) {
            const department = await transaction.department.findUnique({
              where: { id: target.departmentId },
              select: { headId: true },
            });
            if (department?.headId && department.headId !== target.id) {
              throw new ApiError(409, "Un autre chef est déjà affecté à ce département.");
            }
            await transaction.department.update({
              where: { id: target.departmentId },
              data: { headId: target.id },
            });
          } else {
            await transaction.department.updateMany({
              where: { id: target.departmentId, headId: target.id },
              data: { headId: null },
            });
          }
        }
        await transaction.user.update({ where: { id: target.id }, data: { isActive: active } });
        if (!active) await transaction.session.deleteMany({ where: { userId: target.id } });
        await transaction.auditLog.create({
          data: {
            actorId: session.user.id,
            action: active ? "ACCOUNT_ACTIVATED" : "ACCOUNT_DEACTIVATED",
            resource: "USER",
            entityId: target.id,
            metadata: { email: target.email, role: target.role },
          },
        });
      });
      return NextResponse.json({ isActive: active });
    }

    if (data.departmentId !== undefined && session.user.role !== Role.DIRECTOR) {
      throw new ApiError(403, "Vous ne pouvez pas transférer un compte vers un autre département.");
    }
    if (target.role === Role.DEPARTMENT_HEAD && data.departmentId !== undefined && data.departmentId !== target.departmentId) {
      throw new ApiError(400, "L’affectation du chef de département se modifie depuis la gestion des départements.");
    }
    const departmentId = data.departmentId === undefined ? target.departmentId : data.departmentId;
    if (!departmentId) throw new ApiError(400, "Le compte doit rester rattaché à un département.");
    const changedFields = Object.keys(data).filter((key) => key !== "id" && key !== "action");

    const updated = await prisma.$transaction(async (transaction) => {
      let academicClassId = data.academicClassId === undefined
        ? target.academicClassId
        : data.academicClassId;
      const groupId = data.groupId === undefined ? target.groupId : data.groupId;
      let specialtyId = data.specialtyId === undefined ? target.specialtyId : data.specialtyId;
      let yearLevel: number | null | undefined;
      let groupName: string | null | undefined;
      let program = data.program;

      if (target.role === Role.STUDENT) {
        if (academicClassId) {
          const academicClass = await transaction.academicClass.findFirst({
            where: { id: academicClassId, specialty: { departmentId } },
            select: { id: true, specialtyId: true, yearLevel: true },
          });
          if (!academicClass) throw new ApiError(400, "La classe doit appartenir au département du compte.");
          if (specialtyId && specialtyId !== academicClass.specialtyId) {
            throw new ApiError(400, "La spécialité ne correspond pas à la classe.");
          }
          specialtyId = academicClass.specialtyId;
          yearLevel = academicClass.yearLevel;
        }
        if (specialtyId) {
          const specialty = await transaction.specialty.findFirst({
            where: { id: specialtyId, departmentId },
            select: { name: true },
          });
          if (!specialty) throw new ApiError(400, "La spécialité doit appartenir au département du compte.");
          if (program === undefined) program = specialty.name;
        }
        if (groupId) {
          const group = await transaction.studentGroup.findFirst({
            where: {
              id: groupId,
              academicClass: {
                ...(academicClassId ? { id: academicClassId } : {}),
                specialty: { departmentId },
              },
            },
            select: {
              id: true,
              code: true,
              academicClassId: true,
              academicClass: { select: { specialtyId: true, yearLevel: true } },
            },
          });
          if (!group || (academicClassId && group.academicClassId !== academicClassId)) {
            throw new ApiError(400, "Le groupe doit appartenir à la classe du compte.");
          }
          if (!academicClassId) {
            academicClassId = group.academicClassId;
            if (specialtyId && specialtyId !== group.academicClass.specialtyId) {
              throw new ApiError(400, "Le groupe ne correspond pas à la spécialité du compte.");
            }
            specialtyId = group.academicClass.specialtyId;
            yearLevel = group.academicClass.yearLevel;
            if (program === undefined) {
              const specialty = await transaction.specialty.findUnique({
                where: { id: specialtyId },
                select: { name: true },
              });
              program = specialty?.name ?? null;
            }
          }
          groupName = group.code;
        }
      } else if (data.academicClassId !== undefined || data.specialtyId !== undefined || data.groupId !== undefined) {
        throw new ApiError(400, "Les affectations de classe sont réservées aux étudiants.");
      }

      let courseIds: string[] | undefined;
      if (data.courseIds !== undefined) {
        if (target.role !== Role.PROFESSOR) throw new ApiError(400, "Seuls les enseignants peuvent recevoir des cours.");
        const uniqueCourseIds = [...new Set(data.courseIds)];
        const courses = await transaction.course.findMany({
          where: {
            id: { in: uniqueCourseIds },
            ...(session.user.role === Role.DEPARTMENT_HEAD ? { departmentId: session.user.departmentId ?? undefined } : {}),
          },
          select: { id: true, departmentId: true },
        });
        if (courses.length !== uniqueCourseIds.length || courses.some((course) => course.departmentId !== departmentId)) {
          throw new ApiError(400, "Une affectation de cours est invalide ou hors département.");
        }
        courseIds = uniqueCourseIds;
      }

      const user = await transaction.user.update({
        where: { id: target.id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.email !== undefined ? { email: data.email.toLocaleLowerCase("en-US") } : {}),
          ...(data.phone !== undefined ? { phone: data.phone } : {}),
          ...(data.address !== undefined ? { address: data.address } : {}),
          ...(session.user.role === Role.DIRECTOR && departmentId !== target.departmentId ? { departmentId } : {}),
          ...(target.role === Role.STUDENT
            ? {
              ...(program !== undefined ? { program } : {}),
              specialtyId,
              academicClassId,
              groupId,
                ...(yearLevel !== undefined ? { yearLevel } : {}),
                ...(groupName !== undefined ? { groupName } : {}),
                ...(data.groupId === null ? { groupName: null } : {}),
              }
            : {}),
        },
        select: { id: true, name: true, email: true, role: true, departmentId: true },
      });

      if (courseIds !== undefined && target.role === Role.PROFESSOR) {
        await transaction.courseAssignment.deleteMany({
          where: {
            professorId: target.id,
            ...(session.user.role === Role.DEPARTMENT_HEAD
              ? { course: { departmentId: session.user.departmentId ?? undefined } }
              : {}),
          },
        });
        if (courseIds.length) {
          await transaction.courseAssignment.createMany({
            data: courseIds.map((courseId) => ({ professorId: target.id, courseId })),
            skipDuplicates: true,
          });
        }
      }

      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "ACCOUNT_UPDATED",
          resource: "USER",
          entityId: target.id,
          metadata: { email: user.email, fields: changedFields },
        },
      });
      return user;
    });

    return NextResponse.json({ user: updated });
  } catch (error) {
    unstable_rethrow(error);
    return apiErrorResponse(error);
  }
}
