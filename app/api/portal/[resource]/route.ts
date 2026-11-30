import {
  ApplicationStatus,
  AttendanceStatus,
  RequestStatus,
  Role,
} from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse, jsonNotAuthenticated } from "@/lib/api-response";
import { getCurrentSession, type AuthenticatedSession } from "@/lib/auth";
import {
  assertDepartmentScope,
  courseScope,
  requireRoles,
  userDepartmentId,
} from "@/lib/authorization";
import { prisma } from "@/lib/db";
import {
  canAssignExamProctors,
  canCreateExamType,
  EXAM_TYPE_VALUES,
} from "@/lib/exam-permissions";
import { createUserNotification, notifyDepartmentHead } from "@/lib/notifications";
import { loadPortalData } from "@/lib/portal-data";
import { canTransitionApplication, canTransitionRequest } from "@/lib/workflows";

type RouteContext = { params: Promise<{ resource: string }> };

const requestSchema = z.object({
  title: z.string().trim().min(3).max(180),
  details: z.string().trim().min(5).max(5000),
});

const profileSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
}).refine((value) => Object.keys(value).length > 0);

async function jsonBody(request: Request) {
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, "Le corps de la requête doit être un JSON valide.");
  }
}

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ApiError(400, "Les informations fournies sont invalides.");
  return result.data;
}

function jsonCreated(data: unknown) {
  return NextResponse.json(data, { status: 201 });
}

async function requireCourse(session: AuthenticatedSession, courseId: string) {
  const course = await prisma.course.findFirst({
    where: { id: courseId, ...courseScope(session) },
  });
  if (!course) throw new ApiError(404, "Cours introuvable dans votre périmètre.");
  return course;
}

async function requireDepartmentCourseManager(session: AuthenticatedSession, courseId: string) {
  requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new ApiError(404, "Cours introuvable.");
  assertDepartmentScope(session, course.departmentId);
  return course;
}

async function resolveScheduleGroup(
  course: { id: string; departmentId: string; specialtyId: string | null },
  groupId: string | null | undefined,
  groupName: string | null | undefined,
) {
  const normalizedName = groupName?.trim() || null;
  if (!groupId && !normalizedName) return { id: null, code: null };

  const group = await prisma.studentGroup.findFirst({
    where: {
      ...(groupId ? { id: groupId } : { code: normalizedName ?? undefined }),
      academicClass: {
        ...(course.specialtyId ? { specialtyId: course.specialtyId } : {}),
        specialty: { departmentId: course.departmentId },
      },
    },
    select: { id: true, code: true },
  });
  if (!group || (normalizedName && normalizedName !== group.code)) {
    throw new ApiError(400, "Le groupe doit appartenir à la filière et au département du cours.");
  }
  return group;
}

async function assertRoomInDepartment(roomId: string | null | undefined, departmentId: string) {
  if (!roomId) return;
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: { buildingRef: { select: { departmentId: true } } },
  });
  if (!room || (room.buildingRef?.departmentId && room.buildingRef.departmentId !== departmentId)) {
    throw new ApiError(400, "La salle doit appartenir au département du cours.");
  }
}

async function assertScheduleHasNoConflict(input: {
  courseId: string;
  departmentId: string;
  weekday: number;
  startsAt: Date;
  endsAt: Date;
  roomId: string | null | undefined;
  groupId: string | null;
  groupName: string | null;
  excludeId?: string;
}) {
  const course = await prisma.course.findUnique({
    where: { id: input.courseId },
    select: { assignments: { select: { professorId: true } } },
  });
  if (!course) throw new ApiError(404, "Cours introuvable.");

  const departmentConflicts = [
    ...(input.groupId ? [{ groupId: input.groupId }] : input.groupName ? [{ groupName: input.groupName }] : []),
    ...(course.assignments.length
      ? [{
          course: {
            assignments: {
              some: { professorId: { in: course.assignments.map(({ professorId }) => professorId) } },
            },
          },
        }]
      : []),
  ];
  const conflicts = [
    ...(input.roomId ? [{ roomId: input.roomId }] : []),
    ...(departmentConflicts.length
      ? [{ departmentId: input.departmentId, OR: departmentConflicts }]
      : []),
  ];
  if (!conflicts.length) return;

  const conflict = await prisma.scheduleEntry.findFirst({
    where: {
      weekday: input.weekday,
      startsAt: { lt: input.endsAt },
      endsAt: { gt: input.startsAt },
      ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
      OR: conflicts,
    },
    select: { id: true },
  });
  if (conflict) {
    throw new ApiError(409, "Cette séance chevauche déjà un cours pour la salle, le groupe ou l’enseignant.");
  }
}

async function canMessage(session: AuthenticatedSession, recipientId: string) {
  const recipient = await prisma.user.findUnique({
    where: { id: recipientId },
    select: { id: true, role: true, departmentId: true },
  });
  if (!recipient) throw new ApiError(404, "Destinataire introuvable.");
  if (recipient.id === session.user.id) throw new ApiError(400, "Vous ne pouvez pas vous écrire à vous-même.");
  if (session.user.role === Role.DIRECTOR || recipient.role === Role.DIRECTOR) return;
  if (session.user.departmentId && session.user.departmentId === recipient.departmentId) return;

  const sharedCourse =
    session.user.role === Role.STUDENT
      ? await prisma.enrollment.findFirst({
          where: {
            studentId: session.user.id,
            course: { assignments: { some: { professorId: recipient.id } } },
          },
          select: { id: true },
        })
      : session.user.role === Role.PROFESSOR
        ? await prisma.courseAssignment.findFirst({
            where: {
              professorId: session.user.id,
              course: { enrollments: { some: { studentId: recipient.id } } },
            },
            select: { id: true },
          })
        : null;

  if (!sharedCourse) throw new ApiError(403, "Vous ne pouvez pas contacter ce destinataire.");
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const session = await getCurrentSession();
    if (!session) return jsonNotAuthenticated();
    const { resource } = await context.params;
    return NextResponse.json(
      await loadPortalData(resource, session, new URL(_request.url).searchParams),
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await getCurrentSession();
    if (!session) return jsonNotAuthenticated();
    const { resource } = await context.params;
    const input = await jsonBody(request);

    if (resource === "profile") {
      const data = parse(profileSchema, input);
      const user = await prisma.$transaction(async (transaction) => {
        const updated = await transaction.user.update({
          where: { id: session.user.id },
          data,
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            address: true,
            role: true,
            departmentId: true,
          },
        });
        await transaction.auditLog.create({
          data: {
            actorId: session.user.id,
            action: "PROFILE_UPDATED",
            resource: "USER",
            entityId: session.user.id,
            metadata: { fields: Object.keys(data) },
          },
        });
        return updated;
      });
      return NextResponse.json({ user });
    }

    if (resource === "student-issues") {
      requireRoles(session, Role.PROFESSOR);
      const data = parse(
        z.object({
          studentId: z.string().uuid(),
          title: z.string().trim().min(3).max(180),
          details: z.string().trim().min(5).max(5000),
        }),
        input,
      );
      const enrollment = await prisma.enrollment.findFirst({
        where: {
          studentId: data.studentId,
          course: { assignments: { some: { professorId: session.user.id } } },
        },
        include: {
          student: { select: { id: true, name: true, studentNumber: true } },
          course: { select: { departmentId: true, title: true } },
        },
      });
      if (!enrollment) {
        throw new ApiError(404, "Cet étudiant n’est inscrit à aucun de vos cours.");
      }

      const issue = await prisma.$transaction(async (transaction) => {
        const created = await transaction.onlineRequest.create({
          data: {
            ownerId: session.user.id,
            departmentId: enrollment.course.departmentId,
            type: "STUDENT_INFORMATION_ISSUE",
            title: `Dossier étudiant · ${enrollment.student.name} · ${data.title}`,
            details: [
              `Étudiant : ${enrollment.student.name} (${enrollment.student.studentNumber ?? "matricule non renseigné"})`,
              `Cours partagé : ${enrollment.course.title}`,
              "",
              data.details,
            ].join("\n"),
          },
        });
        await notifyDepartmentHead(
          transaction,
          enrollment.course.departmentId,
          "Signalement de dossier étudiant",
          `${session.user.name} · ${enrollment.student.name}`,
          "/chef-departement/validations",
        );
        return created;
      });
      return jsonCreated({ record: issue });
    }

    if (resource === "reclamations") {
      requireRoles(session, Role.STUDENT);
      const data = parse(requestSchema, input);
      const complaint = await prisma.$transaction(async (transaction) => {
        const created = await transaction.complaint.create({
          data: {
            ownerId: session.user.id,
            departmentId: session.user.departmentId,
            subject: data.title,
            details: data.details,
          },
        });
        if (session.user.departmentId) {
          await notifyDepartmentHead(
            transaction,
            session.user.departmentId,
            "Nouvelle réclamation",
            `${session.user.name} · ${data.title}`,
            "/chef-departement/reclamations",
          );
        }
        return created;
      });
      return jsonCreated({ record: complaint });
    }

    if (resource === "documents" && session.user.role === Role.PROFESSOR) {
      const data = parse(
        z.object({
          courseId: z.string().uuid(),
          title: z.string().trim().min(3).max(180),
          details: z.string().trim().max(5000).optional(),
          url: z.string().url().max(2000),
          mediaType: z.string().trim().min(2).max(120),
        }),
        input,
      );
      await requireCourse(session, data.courseId);
      const url = new URL(data.url);
      if (url.protocol !== "https:" && url.protocol !== "http:") {
        throw new ApiError(400, "Le lien doit utiliser HTTP ou HTTPS.");
      }
      const material = await prisma.learningMaterial.create({
        data: {
          courseId: data.courseId,
          uploadedById: session.user.id,
          title: data.title,
          description: data.details,
          storageKey: url.toString(),
          mediaType: data.mediaType,
        },
      });
      return jsonCreated({ record: material });
    }

    if (["demandes", "documents", "stages"].includes(resource)) {
      requireRoles(session, Role.STUDENT);
      const data = parse(requestSchema, input);
      const type = resource === "documents" ? "DOCUMENT" : resource === "stages" ? "INTERNSHIP" : "OTHER";
      const created = await prisma.$transaction(async (transaction) => {
        const request = await transaction.onlineRequest.create({
          data: {
            ownerId: session.user.id,
            departmentId: session.user.departmentId,
            type,
            title: data.title,
            details: data.details,
          },
        });
        if (session.user.departmentId) {
          await notifyDepartmentHead(
            transaction,
            session.user.departmentId,
            "Nouvelle demande étudiante",
            `${session.user.name} · ${data.title}`,
            "/chef-departement/validations",
          );
        }
        return request;
      });
      return jsonCreated({ record: created });
    }

    if (resource === "absences") {
      if (session.user.role === Role.STUDENT) {
        const data = parse(
          z.object({
            attendanceRecordId: z.string().uuid(),
            details: z.string().trim().min(5).max(5000),
          }),
          input,
        );
        const attendance = await prisma.attendanceRecord.findFirst({
          where: {
            id: data.attendanceRecordId,
            studentId: session.user.id,
            status: AttendanceStatus.ABSENT,
            justificationRequest: null,
          },
          include: { session: { include: { course: true } } },
        });
        if (!attendance) throw new ApiError(404, "Absence introuvable ou déjà justifiée.");

        const created = await prisma.$transaction(async (transaction) => {
          const request = await transaction.onlineRequest.create({
            data: {
              ownerId: session.user.id,
              departmentId: attendance.session.course.departmentId,
              attendanceRecordId: attendance.id,
              type: "ABSENCE_JUSTIFICATION",
              title: `Justificatif · ${attendance.session.course.title}`,
              details: data.details,
            },
          });
          await notifyDepartmentHead(
            transaction,
            attendance.session.course.departmentId,
            "Justificatif d’absence à examiner",
            `${session.user.name} · ${attendance.session.course.title}`,
            "/chef-departement/validations",
          );
          return request;
        });
        return jsonCreated({ record: created });
      }

      requireRoles(session, Role.PROFESSOR);
      const data = parse(
        z.object({
          courseId: z.string().uuid(),
          startsAt: z.coerce.date(),
          endsAt: z.coerce.date().optional(),
          topic: z.string().trim().max(180).optional(),
          entries: z.array(z.object({
            studentId: z.string().uuid(),
            status: z.enum(["PRESENT", "ABSENT", "LATE"]),
          })).min(1).max(200),
        }),
        input,
      );
      await requireCourse(session, data.courseId);
      const enrolled = await prisma.enrollment.findMany({
        where: {
          courseId: data.courseId,
          studentId: { in: data.entries.map((entry) => entry.studentId) },
        },
        select: { studentId: true },
      });
      if (enrolled.length !== new Set(data.entries.map((entry) => entry.studentId)).size) {
        throw new ApiError(400, "La liste contient un étudiant non inscrit à ce cours ou des doublons.");
      }

      const attendance = await prisma.$transaction(async (transaction) => {
        const createdSession = await transaction.attendanceSession.create({
          data: {
            courseId: data.courseId,
            createdById: session.user.id,
            startsAt: data.startsAt,
            endsAt: data.endsAt,
            topic: data.topic,
          },
        });
        await transaction.attendanceRecord.createMany({
          data: data.entries.map((entry) => ({
            sessionId: createdSession.id,
            studentId: entry.studentId,
            status: entry.status,
          })),
        });
        return createdSession;
      });
      return jsonCreated({ record: attendance });
    }

    if (resource === "annonces") {
      requireRoles(session, Role.PROFESSOR, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          title: z.string().trim().min(3).max(180),
          details: z.string().trim().min(5).max(10000),
          category: z.string().trim().min(2).max(60).default("INFORMATION"),
        }),
        input,
      );
      if (session.user.role !== Role.DIRECTOR && !session.user.departmentId) {
        throw new ApiError(403, "Votre compte n’est rattaché à aucun département.");
      }
      const announcement = await prisma.announcement.create({
        data: {
          title: data.title,
          body: data.details,
          category: data.category,
          createdById: session.user.id,
          departmentId: session.user.role === Role.DIRECTOR ? null : session.user.departmentId,
          publishedAt: new Date(),
        },
      });
      return jsonCreated({ record: announcement });
    }

    if (resource === "messagerie" || resource === "messagerie-professionnelle") {
      const data = parse(
        z.object({
          recipientId: z.string().uuid(),
          subject: z.string().trim().min(2).max(180),
          body: z.string().trim().min(1).max(10000),
        }),
        input,
      );
      await canMessage(session, data.recipientId);
      const conversation = await prisma.$transaction(async (transaction) => {
        const createdConversation = await transaction.conversation.create({
          data: {
            subject: data.subject,
            participants: {
              create: [{ userId: session.user.id }, { userId: data.recipientId }],
            },
          },
        });
        await transaction.message.create({
          data: {
            conversationId: createdConversation.id,
            senderId: session.user.id,
            body: data.body,
          },
        });
        await createUserNotification(
          transaction,
          data.recipientId,
          "Nouveau message",
          `${session.user.name} · ${data.subject}`,
          "/messagerie",
        );
        return transaction.conversation.update({
          where: { id: createdConversation.id },
          data: { updatedAt: new Date() },
        });
      });
      return jsonCreated({ record: conversation });
    }

    if (resource === "applications") {
      requireRoles(session, Role.STUDENT);
      const data = parse(
        z.object({
          offerId: z.string().uuid(),
          message: z.string().trim().max(5000).optional(),
        }),
        input,
      );
      const offer = await prisma.internshipOffer.findFirst({
        where: {
          id: data.offerId,
          published: true,
          OR: [{ deadline: null }, { deadline: { gte: new Date() } }],
        },
        select: { id: true, departmentId: true, title: true },
      });
      if (!offer) throw new ApiError(404, "Cette offre n’est plus disponible.");
      const application = await prisma.$transaction(async (transaction) => {
        const created = await transaction.internshipApplication.create({
          data: { offerId: offer.id, studentId: session.user.id, message: data.message },
        });
        if (offer.departmentId) {
          await notifyDepartmentHead(
            transaction,
            offer.departmentId,
            "Nouvelle candidature de stage",
            `${session.user.name} · ${offer.title}`,
            "/chef-departement/applications",
          );
        }
        return created;
      });
      return jsonCreated({ record: application });
    }

    if (resource === "offres") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          title: z.string().trim().min(3).max(180),
          company: z.string().trim().min(2).max(180),
          description: z.string().trim().min(5).max(10000),
          location: z.string().trim().min(2).max(160),
          offerType: z.string().trim().min(2).max(40),
          deadline: z.coerce.date().optional(),
        }),
        input,
      );
      const offer = await prisma.internshipOffer.create({
        data: {
          ...data,
          published: true,
          departmentId: session.user.role === Role.DIRECTOR ? null : userDepartmentId(session),
        },
      });
      return jsonCreated({ record: offer });
    }

    if (resource === "evenements") {
      const data = parse(
        z.object({
          title: z.string().trim().min(3).max(180),
          details: z.string().trim().min(5).max(5000),
          location: z.string().trim().min(2).max(160),
          startsAt: z.coerce.date(),
          endsAt: z.coerce.date().optional(),
        }),
        input,
      );
      const canPublish =
        session.user.role === Role.DEPARTMENT_HEAD || session.user.role === Role.DIRECTOR;
      const departmentId = session.user.role === Role.DIRECTOR ? null : session.user.departmentId;
      const event = await prisma.$transaction(async (transaction) => {
        const created = await transaction.universityEvent.create({
          data: {
            title: data.title,
            description: data.details,
            location: data.location,
            startsAt: data.startsAt,
            endsAt: data.endsAt,
            createdById: session.user.id,
            departmentId,
            status: canPublish ? "PUBLISHED" : "PENDING",
          },
        });
        if (!canPublish && departmentId) {
          await notifyDepartmentHead(
            transaction,
            departmentId,
            "Proposition d’événement à examiner",
            `${session.user.name} · ${data.title}`,
            "/chef-departement/evenements",
          );
        }
        return created;
      });
      return jsonCreated({ record: event });
    }

    if (resource === "bibliotheque") {
      const data = parse(z.object({ itemId: z.string().uuid() }), input);
      const loan = await prisma.$transaction(async (transaction) => {
        const item = await transaction.libraryItem.findUnique({ where: { id: data.itemId } });
        if (!item) throw new ApiError(404, "Ouvrage introuvable.");
        const activeLoans = await transaction.libraryLoan.count({
          where: { itemId: item.id, status: { in: ["APPROVED", "BORROWED"] } },
        });
        const existingRequest = await transaction.libraryLoan.findFirst({
          where: {
            itemId: item.id,
            borrowerId: session.user.id,
            status: { in: ["REQUESTED", "APPROVED", "BORROWED"] },
          },
        });
        if (existingRequest) throw new ApiError(409, "Vous avez déjà un prêt actif ou en attente pour cet ouvrage.");
        if (activeLoans >= item.totalCopies) throw new ApiError(409, "Aucun exemplaire n’est actuellement disponible.");
        return transaction.libraryLoan.create({
          data: { itemId: item.id, borrowerId: session.user.id },
        });
      });
      return jsonCreated({ record: loan });
    }

    if (resource === "notes") {
      requireRoles(session, Role.PROFESSOR);
      const data = parse(
        z.object({
          studentId: z.string().uuid(),
          courseId: z.string().uuid(),
          examId: z.string().uuid(),
          value: z.number().min(0).max(20),
          maxValue: z.number().positive().max(100).default(20),
          coefficient: z.number().positive().max(20).default(1),
          comment: z.string().trim().max(1000).optional(),
        }).refine((value) => value.value <= value.maxValue),
        input,
      );
      const course = await requireCourse(session, data.courseId);
      const [enrollment, exam] = await Promise.all([
        prisma.enrollment.findFirst({
          where: { studentId: data.studentId, courseId: data.courseId },
          include: { student: { select: { name: true } } },
        }),
        prisma.exam.findFirst({ where: { id: data.examId, courseId: data.courseId } }),
      ]);
      if (!enrollment || !exam) throw new ApiError(400, "L’étudiant ou l’évaluation ne correspond pas à ce cours.");
      const grade = await prisma.$transaction(async (transaction) => {
        const savedGrade = await transaction.grade.upsert({
          where: { studentId_examId: { studentId: data.studentId, examId: data.examId } },
          update: {
            courseId: data.courseId,
            enteredById: session.user.id,
            value: data.value,
            maxValue: data.maxValue,
            coefficient: data.coefficient,
            comment: data.comment,
            published: false,
          },
          create: {
            studentId: data.studentId,
            courseId: data.courseId,
            examId: data.examId,
            enteredById: session.user.id,
            value: data.value,
            maxValue: data.maxValue,
            coefficient: data.coefficient,
            comment: data.comment,
          },
        });
        await notifyDepartmentHead(
          transaction,
          course.departmentId,
          "Note à valider",
          `${enrollment.student.name} · ${course.title}`,
          "/chef-departement/notes",
        );
        return savedGrade;
      });
      return jsonCreated({ record: grade });
    }

    if (resource === "examens") {
      requireRoles(session, Role.PROFESSOR, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          courseId: z.string().uuid(),
          title: z.string().trim().min(3).max(180),
          type: z.enum(EXAM_TYPE_VALUES),
          startsAt: z.coerce.date(),
          durationMin: z.number().int().min(15).max(600),
          roomId: z.string().uuid().optional(),
          professorIds: z.array(z.string().uuid()).max(20).default([]),
        }),
        input,
      );
      if (!canCreateExamType(session.user.role, data.type)) {
        throw new ApiError(403, "Seul le chef de département peut planifier un examen final ou un devoir surveillé.");
      }
      if (data.professorIds.length && !canAssignExamProctors(session.user.role)) {
        throw new ApiError(403, "Seul le chef de département peut affecter les enseignants surveillants.");
      }
      const course = session.user.role === Role.PROFESSOR
        ? await requireCourse(session, data.courseId)
        : await requireDepartmentCourseManager(session, data.courseId);
      await assertRoomInDepartment(data.roomId, course.departmentId);
      const professorIds = [...new Set(data.professorIds)];
      const exam = await prisma.$transaction(async (transaction) => {
        if (professorIds.length) {
          const assignments = await transaction.courseAssignment.findMany({
            where: { courseId: course.id, professorId: { in: professorIds } },
            select: { professorId: true },
          });
          if (assignments.length !== professorIds.length) {
            throw new ApiError(400, "Les surveillants doivent être affectés au cours sélectionné.");
          }
        }
        const created = await transaction.exam.create({
          data: {
            courseId: course.id,
            title: data.title,
            type: data.type,
            startsAt: data.startsAt,
            durationMin: data.durationMin,
            roomId: data.roomId,
            status: "PUBLISHED",
          },
        });
        if (professorIds.length) {
          await transaction.examProctor.createMany({
            data: professorIds.map((professorId) => ({ examId: created.id, professorId })),
          });
        }
        return created;
      });
      return jsonCreated({ record: exam });
    }

    if (resource === "salles") {
      requireRoles(session, Role.DIRECTOR);
      const data = parse(
        z.object({
          code: z.string().trim().min(1).max(40),
          building: z.string().trim().min(2).max(100),
          capacity: z.number().int().min(1).max(5000),
        }),
        input,
      );
      const room = await prisma.room.create({ data });
      return jsonCreated({ record: room });
    }

    if (resource === "cours") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          code: z.string().trim().min(2).max(30),
          title: z.string().trim().min(3).max(180),
          description: z.string().trim().max(5000).optional(),
          credits: z.number().int().min(0).max(60),
          semester: z.number().int().min(1).max(12),
          academicYear: z.string().trim().regex(/^\d{4}-\d{4}$/),
          program: z.string().trim().min(2).max(160),
          departmentId: z.string().uuid().optional(),
          professorId: z.string().uuid().optional(),
        }),
        input,
      );
      const departmentId = session.user.role === Role.DIRECTOR ? data.departmentId : userDepartmentId(session);
      if (!departmentId) throw new ApiError(400, "Le département du cours est requis.");
      assertDepartmentScope(session, departmentId);
      const course = await prisma.$transaction(async (transaction) => {
        const created = await transaction.course.create({
          data: {
            code: data.code,
            title: data.title,
            description: data.description,
            credits: data.credits,
            semester: data.semester,
            academicYear: data.academicYear,
            program: data.program,
            departmentId,
          },
        });
        if (data.professorId) {
          const professor = await transaction.user.findFirst({
            where: { id: data.professorId, role: Role.PROFESSOR, departmentId },
            select: { id: true },
          });
          if (!professor) throw new ApiError(400, "L’enseignant doit appartenir au département du cours.");
          await transaction.courseAssignment.create({
            data: { courseId: created.id, professorId: professor.id },
          });
        }
        return created;
      });
      return jsonCreated({ record: course });
    }

    if (resource === "equipe") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({ courseId: z.string().uuid(), professorId: z.string().uuid() }),
        input,
      );
      const course = await requireDepartmentCourseManager(session, data.courseId);
      const professor = await prisma.user.findFirst({
        where: {
          id: data.professorId,
          role: Role.PROFESSOR,
          departmentId: course.departmentId,
        },
        select: { id: true },
      });
      if (!professor) throw new ApiError(400, "L’enseignant doit appartenir au département du cours.");
      const assignment = await prisma.courseAssignment.create({
        data: { courseId: course.id, professorId: professor.id },
      });
      return jsonCreated({ record: assignment });
    }

    if (resource === "inscriptions") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          studentId: z.string().uuid(),
          courseId: z.string().uuid(),
          academicYear: z.string().trim().regex(/^\d{4}-\d{4}$/),
          groupName: z.string().trim().max(40).optional(),
        }),
        input,
      );
      const course = await requireDepartmentCourseManager(session, data.courseId);
      const student = await prisma.user.findFirst({
        where: {
          id: data.studentId,
          role: Role.STUDENT,
          departmentId: course.departmentId,
        },
        select: { id: true },
      });
      if (!student) throw new ApiError(400, "L’étudiant doit appartenir au département du cours.");
      const enrollment = await prisma.enrollment.create({
        data: {
          studentId: student.id,
          courseId: course.id,
          academicYear: data.academicYear,
          groupName: data.groupName,
        },
      });
      return jsonCreated({ record: enrollment });
    }

    if (resource === "emploi-du-temps") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          courseId: z.string().uuid(),
          roomId: z.string().uuid().nullable().optional(),
          weekday: z.number().int().min(1).max(6),
          startsAt: z.string().regex(/^\d{2}:\d{2}$/),
          endsAt: z.string().regex(/^\d{2}:\d{2}$/),
          groupId: z.string().uuid().nullable().optional(),
          groupName: z.string().trim().max(40).nullable().optional(),
        }),
        input,
      );
      const course = await requireDepartmentCourseManager(session, data.courseId);
      const start = new Date(`1970-01-01T${data.startsAt}:00.000Z`);
      const end = new Date(`1970-01-01T${data.endsAt}:00.000Z`);
      if (end <= start) throw new ApiError(400, "L’heure de fin doit être postérieure à l’heure de début.");
      const group = await resolveScheduleGroup(course, data.groupId, data.groupName);
      await assertRoomInDepartment(data.roomId, course.departmentId);
      await assertScheduleHasNoConflict({
        courseId: course.id,
        departmentId: course.departmentId,
        weekday: data.weekday,
        startsAt: start,
        endsAt: end,
        roomId: data.roomId,
        groupId: group.id,
        groupName: group.code,
      });
      const schedule = await prisma.scheduleEntry.create({
        data: {
          courseId: course.id,
          departmentId: course.departmentId,
          roomId: data.roomId,
          weekday: data.weekday,
          startsAt: start,
          endsAt: end,
          groupId: group.id,
          groupName: group.code,
        },
      });
      return jsonCreated({ record: schedule });
    }

    if (resource === "departements") {
      requireRoles(session, Role.DIRECTOR);
      const data = parse(
        z.object({
          code: z.string().trim().min(2).max(20),
          name: z.string().trim().min(3).max(160),
          description: z.string().trim().max(2000).optional(),
        }),
        input,
      );
      const department = await prisma.department.create({ data });
      return jsonCreated({ record: department });
    }

    if (resource === "plans-etudes") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          title: z.string().trim().min(3).max(180),
          program: z.string().trim().min(2).max(160),
          academicYear: z.string().trim().regex(/^\d{4}-\d{4}$/),
          departmentId: z.string().uuid().optional(),
          courses: z.array(z.object({
            courseId: z.string().uuid(),
            semester: z.number().int().min(1).max(12),
            required: z.boolean().default(true),
          })).min(1).max(100),
        }),
        input,
      );
      const departmentId = session.user.role === Role.DIRECTOR ? data.departmentId : userDepartmentId(session);
      if (!departmentId) throw new ApiError(400, "Le département du plan est requis.");
      assertDepartmentScope(session, departmentId);
      const plan = await prisma.$transaction(async (transaction) => {
        const courses = await transaction.course.findMany({
          where: { id: { in: data.courses.map((entry) => entry.courseId) }, departmentId },
          select: { id: true },
        });
        if (courses.length !== new Set(data.courses.map((entry) => entry.courseId)).size) {
          throw new ApiError(400, "Tous les cours doivent appartenir au département choisi.");
        }
        return transaction.studyPlan.create({
          data: {
            title: data.title,
            program: data.program,
            academicYear: data.academicYear,
            departmentId,
            courses: { create: data.courses },
          },
        });
      });
      return jsonCreated({ record: plan });
    }

    throw new ApiError(404, "Cette opération n’est pas disponible pour ce service.");
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = await getCurrentSession();
    if (!session) return jsonNotAuthenticated();
    const { resource } = await context.params;
    const input = await jsonBody(request);

    if (resource === "profile") {
      const data = parse(profileSchema, input);
      const user = await prisma.user.update({
        where: { id: session.user.id },
        data,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          address: true,
          role: true,
          departmentId: true,
        },
      });
      return NextResponse.json({ user });
    }

    if (resource === "notifications") {
      const data = parse(z.object({ id: z.string().uuid() }), input);
      await prisma.notification.updateMany({
        where: { id: data.id, userId: session.user.id, readAt: null },
        data: { readAt: new Date() },
      });
      return new NextResponse(null, { status: 204 });
    }

    if (resource === "inscriptions") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(z.object({ id: z.string().uuid() }), input);
      const enrollment = await prisma.enrollment.findUnique({
        where: { id: data.id },
        include: { course: true },
      });
      if (!enrollment) throw new ApiError(404, "Inscription introuvable.");
      assertDepartmentScope(session, enrollment.course.departmentId);
      await prisma.enrollment.delete({ where: { id: enrollment.id } });
      return new NextResponse(null, { status: 204 });
    }

    if (resource === "demandes" || resource === "validations") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          id: z.string().uuid(),
          status: z.enum(["IN_REVIEW", "APPROVED", "REJECTED", "NEEDS_INFO"]),
          decisionNote: z.string().trim().max(2000).optional(),
        }),
        input,
      );
      const current = await prisma.onlineRequest.findFirst({
        where: {
          id: data.id,
          ...(session.user.role === Role.DIRECTOR ? {} : { departmentId: userDepartmentId(session) }),
        },
      });
      if (!current) throw new ApiError(404, "Demande introuvable dans votre périmètre.");
      const status = data.status as RequestStatus;
      if (!canTransitionRequest(current.status, status)) {
        throw new ApiError(409, "Cette transition de statut n’est pas autorisée.");
      }
      const updated = await prisma.$transaction(async (transaction) => {
        if (status === RequestStatus.APPROVED && current.attendanceRecordId) {
          await transaction.attendanceRecord.update({
            where: { id: current.attendanceRecordId },
            data: { status: AttendanceStatus.EXCUSED },
          });
        }
        const request = await transaction.onlineRequest.update({
          where: { id: current.id },
          data: {
            status,
            decisionNote: data.decisionNote,
            decidedAt:
              status === RequestStatus.APPROVED || status === RequestStatus.REJECTED
                ? new Date()
                : null,
          },
        });
        const statusLabels: Record<RequestStatus, string> = {
          PENDING: "en attente",
          IN_REVIEW: "en cours d’examen",
          APPROVED: "approuvée",
          REJECTED: "refusée",
          NEEDS_INFO: "en attente d’informations complémentaires",
        };
        await createUserNotification(
          transaction,
          current.ownerId,
          "Mise à jour de votre demande",
          `${current.title} · ${statusLabels[status]}${data.decisionNote ? ` · ${data.decisionNote}` : ""}`,
          current.attendanceRecordId ? "/absences" : "/demandes",
        );
        return request;
      });
      return NextResponse.json({ record: updated });
    }

    if (resource === "plans-etudes") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          id: z.string().uuid(),
          title: z.string().trim().min(3).max(180).optional(),
          program: z.string().trim().min(2).max(160).optional(),
          academicYear: z.string().trim().regex(/^\d{4}-\d{4}$/).optional(),
          courses: z.array(z.object({
            courseId: z.string().uuid(),
            semester: z.number().int().min(1).max(12),
            required: z.boolean().default(true),
          })).min(1).max(100).optional(),
        }).refine((value) => Object.keys(value).some((key) => key !== "id")),
        input,
      );
      const plan = await prisma.studyPlan.findUnique({ where: { id: data.id } });
      if (!plan) throw new ApiError(404, "Plan d’études introuvable.");
      assertDepartmentScope(session, plan.departmentId);
      const updated = await prisma.$transaction(async (transaction) => {
        if (data.courses) {
          const courseIds = data.courses.map((entry) => entry.courseId);
          const existingCourses = await transaction.course.findMany({
            where: { id: { in: courseIds }, departmentId: plan.departmentId },
            select: { id: true },
          });
          if (existingCourses.length !== new Set(courseIds).size) {
            throw new ApiError(400, "Tous les cours doivent appartenir au département du plan.");
          }
          await transaction.studyPlanCourse.deleteMany({ where: { studyPlanId: plan.id } });
          await transaction.studyPlanCourse.createMany({
            data: data.courses.map((entry) => ({ ...entry, studyPlanId: plan.id })),
          });
        }
        return transaction.studyPlan.update({
          where: { id: plan.id },
          data: {
            ...(data.title !== undefined ? { title: data.title } : {}),
            ...(data.program !== undefined ? { program: data.program } : {}),
            ...(data.academicYear !== undefined ? { academicYear: data.academicYear } : {}),
          },
        });
      });
      return NextResponse.json({ record: updated });
    }

    if (resource === "cours") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          id: z.string().uuid(),
          code: z.string().trim().min(2).max(30).optional(),
          title: z.string().trim().min(3).max(180).optional(),
          description: z.string().trim().max(5000).nullable().optional(),
          credits: z.number().int().min(0).max(60).optional(),
          semester: z.number().int().min(1).max(12).optional(),
          academicYear: z.string().trim().regex(/^\d{4}-\d{4}$/).optional(),
          program: z.string().trim().min(2).max(160).optional(),
        }).refine((value) => Object.keys(value).some((key) => key !== "id")),
        input,
      );
      await requireDepartmentCourseManager(session, data.id);
      const updated = await prisma.course.update({
        where: { id: data.id },
        data: {
          ...(data.code !== undefined ? { code: data.code } : {}),
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.credits !== undefined ? { credits: data.credits } : {}),
          ...(data.semester !== undefined ? { semester: data.semester } : {}),
          ...(data.academicYear !== undefined ? { academicYear: data.academicYear } : {}),
          ...(data.program !== undefined ? { program: data.program } : {}),
        },
      });
      return NextResponse.json({ record: updated });
    }

    if (resource === "departements") {
      requireRoles(session, Role.DIRECTOR);
      const data = parse(
        z.object({
          id: z.string().uuid(),
          code: z.string().trim().min(2).max(20).optional(),
          name: z.string().trim().min(3).max(160).optional(),
          description: z.string().trim().max(2000).nullable().optional(),
        }).refine((value) => Object.keys(value).some((key) => key !== "id")),
        input,
      );
      const updated = await prisma.department.update({
        where: { id: data.id },
        data: {
          ...(data.code !== undefined ? { code: data.code } : {}),
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
        },
      });
      return NextResponse.json({ record: updated });
    }

    if (resource === "emploi-du-temps") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          id: z.string().uuid(),
          courseId: z.string().uuid().optional(),
          roomId: z.string().uuid().nullable().optional(),
          weekday: z.number().int().min(1).max(6).optional(),
          startsAt: z.string().regex(/^\d{2}:\d{2}$/).optional(),
          endsAt: z.string().regex(/^\d{2}:\d{2}$/).optional(),
          groupId: z.string().uuid().nullable().optional(),
          groupName: z.string().trim().max(40).nullable().optional(),
        }).refine((value) => Object.keys(value).some((key) => key !== "id")),
        input,
      );
      const entry = await prisma.scheduleEntry.findUnique({ where: { id: data.id } });
      if (!entry) throw new ApiError(404, "Séance introuvable.");
      assertDepartmentScope(session, entry.departmentId);
      const course = data.courseId
        ? await requireDepartmentCourseManager(session, data.courseId)
        : await requireDepartmentCourseManager(session, entry.courseId);
      const startsAt = data.startsAt
        ? new Date(`1970-01-01T${data.startsAt}:00.000Z`)
        : entry.startsAt;
      const endsAt = data.endsAt
        ? new Date(`1970-01-01T${data.endsAt}:00.000Z`)
        : entry.endsAt;
      if (endsAt <= startsAt) throw new ApiError(400, "L’heure de fin doit être postérieure à l’heure de début.");
      const roomId = data.roomId !== undefined ? data.roomId : entry.roomId;
      const groupId = data.groupId !== undefined ? data.groupId : entry.groupId;
      const groupName = data.groupName !== undefined
        ? data.groupName
        : data.groupId !== undefined && data.groupId !== entry.groupId
          ? null
          : entry.groupName;
      const group = await resolveScheduleGroup(course, groupId, groupName);
      await assertRoomInDepartment(roomId, course.departmentId);
      const weekday = data.weekday ?? entry.weekday;
      await assertScheduleHasNoConflict({
        courseId: course.id,
        departmentId: course.departmentId,
        weekday,
        startsAt,
        endsAt,
        roomId,
        groupId: group.id,
        groupName: group.code,
        excludeId: entry.id,
      });
      const updated = await prisma.scheduleEntry.update({
        where: { id: entry.id },
        data: {
          courseId: course.id,
          departmentId: course.departmentId,
          roomId,
          weekday,
          ...(data.startsAt ? { startsAt } : {}),
          ...(data.endsAt ? { endsAt } : {}),
          groupId: group.id,
          groupName: group.code,
        },
      });
      return NextResponse.json({ record: updated });
    }

    if (resource === "examens") {
      requireRoles(session, Role.PROFESSOR, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          id: z.string().uuid(),
          title: z.string().trim().min(3).max(180).optional(),
          type: z.enum(EXAM_TYPE_VALUES).optional(),
          startsAt: z.coerce.date().optional(),
          durationMin: z.number().int().min(15).max(600).optional(),
          roomId: z.string().uuid().nullable().optional(),
        }).refine((value) => Object.keys(value).some((key) => key !== "id")),
        input,
      );
      const exam = await prisma.exam.findUnique({ where: { id: data.id } });
      if (!exam) throw new ApiError(404, "Évaluation introuvable.");
      if (data.type && !canCreateExamType(session.user.role, data.type)) {
        throw new ApiError(403, "Seul le chef de département peut modifier un examen final ou un devoir surveillé.");
      }
      const course = session.user.role === Role.PROFESSOR
        ? await requireCourse(session, exam.courseId)
        : await requireDepartmentCourseManager(session, exam.courseId);
      if (data.roomId) await assertRoomInDepartment(data.roomId, course.departmentId);
      const updated = await prisma.exam.update({
        where: { id: exam.id },
        data: {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.type !== undefined ? { type: data.type } : {}),
          ...(data.startsAt !== undefined ? { startsAt: data.startsAt } : {}),
          ...(data.durationMin !== undefined ? { durationMin: data.durationMin } : {}),
          ...(data.roomId !== undefined ? { roomId: data.roomId } : {}),
        },
      });
      return NextResponse.json({ record: updated });
    }

    if (resource === "annonces") {
      const data = parse(
        z.object({
          id: z.string().uuid(),
          title: z.string().trim().min(3).max(180).optional(),
          details: z.string().trim().min(5).max(10000).optional(),
          category: z.string().trim().min(2).max(60).optional(),
          published: z.boolean().optional(),
        }).refine((value) => Object.keys(value).some((key) => key !== "id")),
        input,
      );
      const announcement = await prisma.announcement.findUnique({ where: { id: data.id } });
      if (!announcement) throw new ApiError(404, "Annonce introuvable.");
      if (session.user.role !== Role.DIRECTOR) {
        requireRoles(session, Role.PROFESSOR, Role.DEPARTMENT_HEAD);
        if (!announcement.departmentId || announcement.departmentId !== session.user.departmentId) {
          throw new ApiError(403, "Cette annonce ne relève pas de votre département.");
        }
        if (
          announcement.createdById !== session.user.id &&
          session.user.role !== Role.DEPARTMENT_HEAD
        ) {
          throw new ApiError(403, "Vous ne pouvez modifier que vos propres annonces.");
        }
      }
      const updated = await prisma.announcement.update({
        where: { id: announcement.id },
        data: {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.details !== undefined ? { body: data.details } : {}),
          ...(data.category !== undefined ? { category: data.category } : {}),
          ...(data.published !== undefined ? { publishedAt: data.published ? new Date() : null } : {}),
        },
      });
      return NextResponse.json({ record: updated });
    }

    if (resource === "bibliotheque") {
      requireRoles(session, Role.DIRECTOR);
      const data = parse(
        z.object({ id: z.string().uuid(), status: z.enum(["APPROVED", "BORROWED", "RETURNED", "REJECTED"]) }),
        input,
      );
      const updated = await prisma.$transaction(async (transaction) => {
        const loan = await transaction.libraryLoan.findUnique({
          where: { id: data.id },
          include: { item: true },
        });
        if (!loan) throw new ApiError(404, "Demande de prêt introuvable.");
        if (data.status === "APPROVED") {
          const activeLoans = await transaction.libraryLoan.count({
            where: { itemId: loan.itemId, status: { in: ["APPROVED", "BORROWED"] } },
          });
          if (activeLoans >= loan.item.totalCopies) {
            throw new ApiError(409, "Aucun exemplaire n’est actuellement disponible.");
          }
        }
        const allowed: Record<string, string[]> = {
          REQUESTED: ["APPROVED", "REJECTED"],
          APPROVED: ["BORROWED", "REJECTED"],
          BORROWED: ["RETURNED"],
          RETURNED: [],
          REJECTED: [],
        };
        if (!allowed[loan.status].includes(data.status)) {
          throw new ApiError(409, "Cette transition de prêt n’est pas autorisée.");
        }
        return transaction.libraryLoan.update({
          where: { id: loan.id },
          data: { status: data.status },
        });
      });
      return NextResponse.json({ record: updated });
    }

    if (resource === "reclamations") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          id: z.string().uuid(),
          status: z.enum(["IN_REVIEW", "APPROVED", "REJECTED", "NEEDS_INFO"]),
          resolution: z.string().trim().max(2000).optional(),
        }),
        input,
      );
      const complaint = await prisma.complaint.findFirst({
        where: {
          id: data.id,
          ...(session.user.role === Role.DIRECTOR ? {} : { departmentId: userDepartmentId(session) }),
        },
      });
      if (!complaint) throw new ApiError(404, "Réclamation introuvable dans votre périmètre.");
      const status = data.status as RequestStatus;
      if (!canTransitionRequest(complaint.status, status)) {
        throw new ApiError(409, "Cette transition de réclamation n’est pas autorisée.");
      }
      const updated = await prisma.$transaction(async (transaction) => {
        const updatedComplaint = await transaction.complaint.update({
          where: { id: complaint.id },
          data: { status, resolution: data.resolution },
        });
        await createUserNotification(
          transaction,
          complaint.ownerId,
          "Mise à jour de votre réclamation",
          `${complaint.subject} · ${status.replaceAll("_", " ")}${data.resolution ? ` · ${data.resolution}` : ""}`,
          "/reclamations",
        );
        return updatedComplaint;
      });
      return NextResponse.json({ record: updated });
    }

    if (resource === "notes") {
      const data = parse(
        z.object({
          id: z.string().uuid(),
          value: z.number().min(0).max(20).optional(),
          comment: z.string().trim().max(1000).nullable().optional(),
          published: z.boolean().optional(),
        }).refine((value) => value.value !== undefined || value.comment !== undefined || value.published !== undefined),
        input,
      );
      const grade = await prisma.grade.findUnique({
        where: { id: data.id },
        include: { course: true, student: { select: { name: true } } },
      });
      if (!grade) throw new ApiError(404, "Note introuvable.");
      if (data.value !== undefined && data.value > Number(grade.maxValue)) {
        throw new ApiError(400, "La note obtenue ne peut pas dépasser la note maximale.");
      }
      if (session.user.role === Role.PROFESSOR) {
        await requireCourse(session, grade.courseId);
        if (grade.enteredById !== session.user.id) throw new ApiError(403, "Cette note n’a pas été saisie par vous.");
        if (data.published !== undefined) throw new ApiError(403, "Seul le responsable académique peut publier les notes.");
      } else {
        requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
        assertDepartmentScope(session, grade.course.departmentId);
        if (data.value !== undefined || data.comment !== undefined) {
          throw new ApiError(403, "La direction peut valider les notes mais ne peut pas les modifier.");
        }
      }
      const isProfessorEdit =
        session.user.role === Role.PROFESSOR &&
        (data.value !== undefined || data.comment !== undefined);
      const published = isProfessorEdit ? false : data.published ?? grade.published;
      const updated = await prisma.$transaction(async (transaction) => {
        const savedGrade = await transaction.grade.update({
          where: { id: grade.id },
          data: {
            ...(data.value !== undefined ? { value: data.value } : {}),
            ...(data.comment !== undefined ? { comment: data.comment } : {}),
            ...(isProfessorEdit || data.published !== undefined ? { published } : {}),
          },
        });
        if (isProfessorEdit) {
          await notifyDepartmentHead(
            transaction,
            grade.course.departmentId,
            "Note à valider",
            `${grade.student.name} · ${grade.course.title}`,
            "/chef-departement/notes",
          );
          if (grade.published) {
            await createUserNotification(
              transaction,
              grade.studentId,
              "Résultat en cours de révision",
              `${grade.course.title} · la note a été retirée temporairement, le temps d’une nouvelle validation.`,
              "/notes",
            );
          }
        } else if (data.published !== undefined && data.published !== grade.published) {
          await createUserNotification(
            transaction,
            grade.studentId,
            data.published ? "Résultat publié" : "Résultat en cours de révision",
            `${grade.course.title} · ${data.published ? "votre note est désormais consultable." : "la note a été retirée temporairement."}`,
            "/notes",
          );
        }
        return savedGrade;
      });
      return NextResponse.json({ record: updated });
    }

    if (resource === "applications") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          id: z.string().uuid(),
          status: z.enum(["IN_REVIEW", "ACCEPTED", "REJECTED"]),
        }),
        input,
      );
      const application = await prisma.internshipApplication.findUnique({
        where: { id: data.id },
        include: { offer: true, student: true },
      });
      if (!application) throw new ApiError(404, "Candidature introuvable.");
      if (application.offer.departmentId) {
        assertDepartmentScope(session, application.offer.departmentId);
      } else if (
        session.user.role !== Role.DIRECTOR &&
        application.student.departmentId !== userDepartmentId(session)
      ) {
        throw new ApiError(403, "Cette candidature ne relève pas de votre département.");
      }
      const next = data.status as ApplicationStatus;
      if (!canTransitionApplication(application.status, next)) {
        throw new ApiError(409, "Cette transition de candidature n’est pas autorisée.");
      }
      const updated = await prisma.$transaction(async (transaction) => {
        const savedApplication = await transaction.internshipApplication.update({
          where: { id: application.id },
          data: { status: next },
        });
        await createUserNotification(
          transaction,
          application.studentId,
          "Mise à jour de votre candidature",
          `${application.offer.title} · ${next.replaceAll("_", " ")}`,
          "/offres",
        );
        return savedApplication;
      });
      return NextResponse.json({ record: updated });
    }

    if (resource === "evenements") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          id: z.string().uuid(),
          title: z.string().trim().min(3).max(180).optional(),
          details: z.string().trim().min(5).max(5000).optional(),
          location: z.string().trim().min(2).max(160).optional(),
          startsAt: z.coerce.date().optional(),
          endsAt: z.coerce.date().nullable().optional(),
          status: z.enum(["PUBLISHED", "REJECTED"]).optional(),
        }).refine((value) => Object.keys(value).some((key) => key !== "id")),
        input,
      );
      const event = await prisma.universityEvent.findUnique({ where: { id: data.id } });
      if (!event) throw new ApiError(404, "Événement introuvable.");
      if (event.departmentId) assertDepartmentScope(session, event.departmentId);
      else requireRoles(session, Role.DIRECTOR);
      if (data.status && event.status !== "PENDING") {
        throw new ApiError(409, "Cet événement a déjà été traité.");
      }
      if (!data.status && event.status !== "PENDING") {
        throw new ApiError(409, "Un événement publié ne peut plus être modifié ici.");
      }
      const updated = await prisma.$transaction(async (transaction) => {
        const savedEvent = await transaction.universityEvent.update({
          where: { id: event.id },
          data: {
            ...(data.title !== undefined ? { title: data.title } : {}),
            ...(data.details !== undefined ? { description: data.details } : {}),
            ...(data.location !== undefined ? { location: data.location } : {}),
            ...(data.startsAt !== undefined ? { startsAt: data.startsAt } : {}),
            ...(data.endsAt !== undefined ? { endsAt: data.endsAt } : {}),
            ...(data.status !== undefined ? { status: data.status } : {}),
          },
        });
        if (data.status) {
          await createUserNotification(
            transaction,
            event.createdById,
            data.status === "PUBLISHED" ? "Événement approuvé" : "Proposition d’événement refusée",
            `${event.title} · ${data.status === "PUBLISHED" ? "votre événement est publié." : "votre proposition n’a pas été retenue."}`,
            "/evenements",
          );
        }
        return savedEvent;
      });
      return NextResponse.json({ record: updated });
    }

    if (resource === "offres") {
      const data = parse(
        z.object({
          id: z.string().uuid(),
          title: z.string().trim().min(3).max(180).optional(),
          company: z.string().trim().min(2).max(180).optional(),
          description: z.string().trim().min(5).max(10000).optional(),
          location: z.string().trim().min(2).max(160).optional(),
          offerType: z.string().trim().min(2).max(40).optional(),
          published: z.boolean().optional(),
          deadline: z.coerce.date().nullable().optional(),
        }).refine((value) => Object.keys(value).some((key) => key !== "id")),
        input,
      );
      const offer = await prisma.internshipOffer.findUnique({ where: { id: data.id } });
      if (!offer) throw new ApiError(404, "Offre introuvable.");
      if (session.user.role === Role.DIRECTOR) {
        requireRoles(session, Role.DIRECTOR);
      } else {
        requireRoles(session, Role.DEPARTMENT_HEAD);
        if (!offer.departmentId) throw new ApiError(403, "Cette offre ne relève pas de votre département.");
        assertDepartmentScope(session, offer.departmentId);
      }
      const updated = await prisma.internshipOffer.update({
        where: { id: offer.id },
        data: {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.company !== undefined ? { company: data.company } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.location !== undefined ? { location: data.location } : {}),
          ...(data.offerType !== undefined ? { offerType: data.offerType } : {}),
          ...(data.published !== undefined ? { published: data.published } : {}),
          ...(data.deadline !== undefined ? { deadline: data.deadline } : {}),
        },
      });
      return NextResponse.json({ record: updated });
    }

    throw new ApiError(404, "Cette modification n’est pas disponible pour ce service.");
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const session = await getCurrentSession();
    if (!session) return jsonNotAuthenticated();
    const { resource } = await context.params;
    const input = await jsonBody(request);

    if (resource === "equipe") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({ courseId: z.string().uuid(), professorId: z.string().uuid() }),
        input,
      );
      const assignment = await prisma.courseAssignment.findFirst({
        where: { courseId: data.courseId, professorId: data.professorId },
        include: { course: true },
      });
      if (!assignment) throw new ApiError(404, "Affectation introuvable.");
      assertDepartmentScope(session, assignment.course.departmentId);
      await prisma.courseAssignment.delete({ where: { id: assignment.id } });
      return new NextResponse(null, { status: 204 });
    }

    const data = parse(z.object({ id: z.string().uuid() }), input);

    if (resource === "emploi-du-temps") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const entry = await prisma.scheduleEntry.findUnique({ where: { id: data.id } });
      if (!entry) throw new ApiError(404, "Séance introuvable.");
      assertDepartmentScope(session, entry.departmentId);
      await prisma.scheduleEntry.delete({ where: { id: entry.id } });
      return new NextResponse(null, { status: 204 });
    }

    if (resource === "reclamations") {
      requireRoles(session, Role.STUDENT);
      const complaint = await prisma.complaint.findFirst({
        where: { id: data.id, ownerId: session.user.id, status: RequestStatus.PENDING },
      });
      if (!complaint) throw new ApiError(404, "Réclamation introuvable ou déjà prise en charge.");
      await prisma.complaint.delete({ where: { id: complaint.id } });
      return new NextResponse(null, { status: 204 });
    }

    if (resource === "annonces") {
      const announcement = await prisma.announcement.findUnique({ where: { id: data.id } });
      if (!announcement) throw new ApiError(404, "Annonce introuvable.");
      if (announcement.createdById !== session.user.id) {
        requireRoles(session, Role.DIRECTOR);
      }
      if (
        announcement.createdById === session.user.id &&
        announcement.departmentId &&
        announcement.departmentId !== session.user.departmentId
      ) {
        throw new ApiError(403, "Cette annonce ne relève pas de votre département.");
      }
      await prisma.announcement.delete({ where: { id: announcement.id } });
      return new NextResponse(null, { status: 204 });
    }

    if (resource === "applications") {
      requireRoles(session, Role.STUDENT);
      const application = await prisma.internshipApplication.findFirst({
        where: { id: data.id, studentId: session.user.id },
      });
      if (!application) throw new ApiError(404, "Candidature introuvable.");
      if (application.status === ApplicationStatus.ACCEPTED || application.status === ApplicationStatus.REJECTED) {
        throw new ApiError(409, "Une candidature traitée ne peut plus être retirée.");
      }
      await prisma.internshipApplication.update({
        where: { id: application.id },
        data: { status: ApplicationStatus.WITHDRAWN },
      });
      return new NextResponse(null, { status: 204 });
    }

    throw new ApiError(404, "La suppression n’est pas disponible pour ce service.");
  } catch (error) {
    return apiErrorResponse(error);
  }
}
