import {
  ApplicationStatus,
  AttendanceStatus,
  Prisma,
  RequestStatus,
  Role,
} from "@prisma/client";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse, fieldError, jsonNotAuthenticated } from "@/lib/api-response";
import { getCurrentSession, type AuthenticatedSession } from "@/lib/auth";
import {
  assertDepartmentScope,
  courseScope,
  requireRoles,
  userDepartmentId,
} from "@/lib/authorization";
import { canManageCreatedContent } from "@/lib/creator-permissions";
import { prisma } from "@/lib/db";
import {
  canAssignExamProctors,
  canCreateExamType,
  EXAM_TYPE_VALUES,
} from "@/lib/exam-permissions";
import {
  createUserNotification,
  getActiveStudentIdsInClass,
  notifyDepartmentHead,
  notifyAnnouncementAudience,
  notifyStudentsInClass,
  notifyUsers,
} from "@/lib/notifications";
import {
  DEFAULT_CLASS_GROUP_CODES,
  lockAcademicClass,
  MAX_CLASS_CAPACITY,
} from "@/lib/academic-class";
import { loadPortalData } from "@/lib/portal-data";
import {
  isExamDateAndSlotAllowed,
  isScheduleWeekdayAndSlotAllowed,
  isSlotInPast,
  parseDateOnly,
  slotLabel,
  todayInInstitutionTimeZone,
  weekdayOf,
} from "@/lib/time-slots";
import { dateOnlySchema, parseInput as parse, slotSchema } from "@/lib/validation";
import { canTransitionApplication, canTransitionRequest } from "@/lib/workflows";

type RouteContext = { params: Promise<{ resource: string }> };

const WEEKDAY_ERROR = "Aucun cours ou séance ne peut être planifié le dimanche.";
const SATURDAY_SESSION_ERROR = "Le samedi, les séances sont autorisées uniquement sur S1 à S3 (avant S4, 13:15).";
const SESSION_TYPES = ["COURS", "TD", "TP"] as const;
const DUPLICATE_CLASS_ERROR = "Cette classe existe déjà pour cette spécialité et cette année (sans distinction de majuscules).";
const WEEKDAY_LABELS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

const requestSchema = z.object({
  title: z.string().trim().min(3).max(180),
  details: z.string().trim().min(5).max(5000),
});

const profileSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  phone: z
    .string()
    .trim()
    .max(40)
    .regex(/^\+?[0-9][0-9 .-]{6,}$/, "Numéro de téléphone invalide (ex. +216 55 234 890).")
    .nullable()
    .optional(),
  address: z.string().trim().max(500).nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, "Aucune modification n’a été fournie.");

async function jsonBody(request: Request) {
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, "Le corps de la requête doit être un JSON valide.");
  }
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
  course: { departmentId: string; specialtyId: string | null; semesterId: string },
  groupId: string | null | undefined,
) {
  if (!groupId) return null;
  const group = await prisma.studentGroup.findFirst({
    where: {
      id: groupId,
      academicClass: {
        ...(course.specialtyId ? { specialtyId: course.specialtyId } : {}),
        specialty: { departmentId: course.departmentId },
        academicYear: { semesters: { some: { id: course.semesterId } } },
      },
    },
    select: { id: true, academicClassId: true, code: true },
  });
  if (!group) {
    throw fieldError(400, "groupId", "Ce groupe n’appartient pas à la filière, au département et à l’année du cours.");
  }
  return group;
}

async function assertRoomInDepartment(roomId: string | null | undefined, departmentId: string) {
  if (!roomId) return;
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: { buildingRef: { select: { departmentId: true } } },
  });
  if (!room) throw fieldError(400, "roomId", "Cette salle n’existe pas.");
  if (room.buildingRef.departmentId && room.buildingRef.departmentId !== departmentId) {
    throw fieldError(400, "roomId", "Cette salle n’appartient pas au département du cours.");
  }
}

async function assertClassMatchesCourse(
  store: Pick<Prisma.TransactionClient, "academicClass">,
  academicClassId: string,
  course: { departmentId: string; specialtyId: string | null; semesterId: string },
) {
  const academicClass = await store.academicClass.findFirst({
    where: {
      id: academicClassId,
      specialty: {
        departmentId: course.departmentId,
        ...(course.specialtyId ? { id: course.specialtyId } : {}),
      },
      academicYear: { semesters: { some: { id: course.semesterId } } },
    },
    select: { id: true },
  });
  if (!academicClass) {
    throw fieldError(400, "academicClassId", "Choisissez une classe de la filière et de l’année du cours.");
  }
}

async function assertScheduleHasNoConflict(input: {
  courseId: string;
  weekday: number;
  slot: number;
  roomId: string | null | undefined;
  groupId: string | null;
  academicClassId: string | null;
  groupAcademicClassId: string | null;
  excludeId?: string;
}) {
  const course = await prisma.course.findUnique({
    where: { id: input.courseId },
    select: { assignments: { select: { professorId: true } } },
  });
  if (!course) throw fieldError(404, "courseId", "Ce cours n’existe pas.");
  const professorIds = course.assignments.map(({ professorId }) => professorId);
  const audienceConflicts: Prisma.ScheduleEntryWhereInput[] = [];
  if (input.academicClassId) {
    audienceConflicts.push(
      { academicClassId: input.academicClassId },
      { studentGroup: { academicClassId: input.academicClassId } },
      { courseId: input.courseId, groupId: null, academicClassId: null },
    );
  } else if (input.groupId) {
    audienceConflicts.push(
      { groupId: input.groupId },
      ...(input.groupAcademicClassId ? [{ academicClassId: input.groupAcademicClassId }] : []),
      { courseId: input.courseId, groupId: null, academicClassId: null },
    );
  } else {
    audienceConflicts.push({ courseId: input.courseId });
  }

  const conflicts = await prisma.scheduleEntry.findMany({
    where: {
      weekday: input.weekday,
      slot: input.slot,
      ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
      OR: [
        ...(input.roomId ? [{ roomId: input.roomId }] : []),
        ...audienceConflicts,
        ...(professorIds.length
          ? [{ course: { assignments: { some: { professorId: { in: professorIds } } } } }]
          : []),
      ],
    },
    select: {
      roomId: true,
      groupId: true,
      academicClassId: true,
      courseId: true,
      studentGroup: { select: { academicClassId: true } },
      course: { select: { assignments: { select: { professorId: true } } } },
    },
  });
  if (!conflicts.length) return;

  const fields: Record<string, string> = {};
  const when = `le créneau ${slotLabel(input.slot)}`;
  for (const conflict of conflicts) {
    if (input.roomId && conflict.roomId === input.roomId) {
      fields.roomId = `Cette salle est déjà occupée sur ${when}.`;
    }
    const sameCourseWideAudience =
      conflict.courseId === input.courseId && !conflict.groupId && !conflict.academicClassId;
    if (
      input.academicClassId &&
      (conflict.academicClassId === input.academicClassId ||
        conflict.studentGroup?.academicClassId === input.academicClassId ||
        sameCourseWideAudience)
    ) {
      fields.academicClassId = `Cette classe a déjà une séance sur ${when}.`;
    } else if (
      input.groupId &&
      (conflict.groupId === input.groupId ||
        (!!input.groupAcademicClassId && conflict.academicClassId === input.groupAcademicClassId) ||
        sameCourseWideAudience)
    ) {
      fields.groupId = `Ce groupe ou sa classe a déjà une séance sur ${when}.`;
    } else if (!input.groupId && !input.academicClassId && conflict.courseId === input.courseId) {
      fields.courseId = `Ce cours a déjà une séance prévue pour ses étudiants sur ${when}.`;
    }
    if (conflict.course.assignments.some(({ professorId }) => professorIds.includes(professorId))) {
      fields.courseId = `Un enseignant de ce cours est déjà occupé sur ${when}.`;
    }
  }
  fields.slot = "Ce créneau est en conflit avec une autre séance (voir les champs signalés).";
  throw new ApiError(409, "Cette séance chevauche déjà un cours pour la salle, la classe/le groupe ou l’enseignant.", fields);
}

async function assertExamHasNoConflict(
  store: Pick<Prisma.TransactionClient, "academicClass" | "exam" | "examProctor" | "scheduleEntry">,
  input: {
    examDate: Date;
    slot: number;
    academicClassId?: string | null;
    roomId: string | null | undefined;
    professorIds: string[];
    excludeId?: string;
  },
) {
  const fields: Record<string, string> = {};
  const when = `le créneau ${slotLabel(input.slot)}`;
  if (input.academicClassId) {
    const academicClass = await store.academicClass.findUnique({
      where: { id: input.academicClassId },
      select: { specialtyId: true, academicYearId: true },
    });
    if (academicClass) {
      const [otherExam, scheduled] = await Promise.all([
        store.exam.findFirst({
          where: {
            academicClassId: input.academicClassId,
            examDate: input.examDate,
            slot: input.slot,
            ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
          },
          select: { id: true },
        }),
        store.scheduleEntry.findFirst({
          where: {
            weekday: weekdayOf(input.examDate),
            slot: input.slot,
            OR: [
              { academicClassId: input.academicClassId },
              { studentGroup: { academicClassId: input.academicClassId } },
              {
                academicClassId: null,
                groupId: null,
                course: {
                  specialtyId: academicClass.specialtyId,
                  semesterRef: { academicYearId: academicClass.academicYearId },
                },
              },
            ],
          },
          select: { id: true },
        }),
      ]);
      if (otherExam || scheduled) {
        fields.academicClassId = `Cette classe a déjà une évaluation ou un cours prévu sur ${when} à cette date.`;
      }
    }
  }
  if (input.roomId) {
    const [otherExam, scheduled] = await Promise.all([
      store.exam.findFirst({
        where: {
          roomId: input.roomId,
          examDate: input.examDate,
          slot: input.slot,
          ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
        },
        select: { id: true },
      }),
      store.scheduleEntry.findFirst({
        where: { roomId: input.roomId, weekday: weekdayOf(input.examDate), slot: input.slot },
        select: { id: true },
      }),
    ]);
    if (otherExam || scheduled) fields.roomId = `Cette salle est déjà occupée sur ${when} à cette date.`;
  }
  if (input.professorIds.length) {
    const [busyExam, busySchedule] = await Promise.all([
      store.examProctor.findFirst({
        where: {
          professorId: { in: input.professorIds },
          exam: {
            examDate: input.examDate,
            slot: input.slot,
            ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
          },
        },
        select: { id: true },
      }),
      store.scheduleEntry.findFirst({
        where: {
          weekday: weekdayOf(input.examDate),
          slot: input.slot,
          course: { assignments: { some: { professorId: { in: input.professorIds } } } },
        },
        select: { id: true },
      }),
    ]);
    if (busyExam || busySchedule) {
      fields.professorIds = `Un surveillant sélectionné est déjà occupé sur ${when}.`;
    }
  }
  if (Object.keys(fields).length) {
    fields.slot = "Ce créneau est en conflit avec une autre activité (voir les champs signalés).";
    throw new ApiError(409, "Cet examen entre en conflit avec une autre activité.", fields);
  }
}

function parseExamDate(value: string) {
  const date = parseDateOnly(value);
  if (!date) throw fieldError(400, "examDate", "Cette date n’existe pas.");
  if (weekdayOf(date) === 0) {
    throw fieldError(400, "examDate", "Aucun examen ne peut avoir lieu un dimanche.");
  }
  if (value < todayInInstitutionTimeZone()) {
    throw fieldError(400, "examDate", "La date de l’examen ne peut pas être dans le passé.");
  }
  return date;
}

function assertExamSlotIsNotInPast(examDate: string, slot: number) {
  if (!isExamDateAndSlotAllowed(examDate, slot)) {
    const date = parseDateOnly(examDate);
    if (date && weekdayOf(date) === 0) {
      throw fieldError(400, "examDate", "Aucun examen ne peut avoir lieu un dimanche.");
    }
    if (date && weekdayOf(date) === 6 && slot >= 4) {
      throw fieldError(
        400,
        "slot",
        "Le samedi, les examens sont autorisés uniquement sur S1 à S3. Le créneau S4 commence à 13:15.",
      );
    }
  }
  if (isSlotInPast(examDate, slot)) {
    throw fieldError(
      400,
      "slot",
      `Le créneau ${slotLabel(slot)} est déjà passé. Choisissez une date ou un créneau futur.`,
    );
  }
}

async function canMessage(session: AuthenticatedSession, recipientId: string) {
  const recipient = await prisma.user.findUnique({
    where: { id: recipientId },
    select: { id: true, role: true, departmentId: true },
  });
  if (!recipient) throw fieldError(404, "recipientId", "Ce destinataire n’existe pas.");
  if (recipient.id === session.user.id) throw fieldError(400, "recipientId", "Vous ne pouvez pas vous écrire à vous-même.");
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

  if (!sharedCourse) throw fieldError(403, "recipientId", "Vous ne pouvez pas contacter ce destinataire.");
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

    if (resource === "classes") {
      requireRoles(session, Role.DEPARTMENT_HEAD);
      const data = parse(
        z.object({
          code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9][A-Za-z0-9._ -]*$/),
          specialtyId: z.string().uuid(),
          academicYearId: z.string().uuid(),
          yearLevel: z.number().int().min(1).max(6),
          capacity: z.number().int().min(1).max(MAX_CLASS_CAPACITY).default(MAX_CLASS_CAPACITY),
        }),
        input,
      );
      const departmentId = userDepartmentId(session);
      const [specialty, academicYear] = await Promise.all([
        prisma.specialty.findFirst({
          where: { id: data.specialtyId, departmentId },
          select: { id: true },
        }),
        prisma.academicYear.findUnique({
          where: { id: data.academicYearId },
          select: { id: true },
        }),
      ]);
      if (!specialty) throw fieldError(400, "specialtyId", "Cette spécialité n’appartient pas à votre département.");
      if (!academicYear) throw fieldError(400, "academicYearId", "Cette année universitaire n’existe pas.");
      const duplicate = await prisma.academicClass.findFirst({
        where: {
          specialtyId: specialty.id,
          academicYearId: academicYear.id,
          code: { equals: data.code, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (duplicate) throw fieldError(409, "code", DUPLICATE_CLASS_ERROR);

      const created = await prisma.$transaction(async (transaction) => {
        const academicClass = await transaction.academicClass.create({
          data: {
            code: data.code,
            specialtyId: specialty.id,
            academicYearId: academicYear.id,
            yearLevel: data.yearLevel,
            capacity: data.capacity,
          },
        });
        await transaction.studentGroup.createMany({
          data: DEFAULT_CLASS_GROUP_CODES.map((code) => ({
            academicClassId: academicClass.id,
            code,
          })),
        });
        await transaction.auditLog.create({
          data: {
            actorId: session.user.id,
            action: "CLASS_CREATED",
            resource: "ACADEMIC_CLASS",
            entityId: academicClass.id,
            metadata: { code: academicClass.code, capacity: academicClass.capacity },
          },
        });
        return academicClass;
      }).catch((error: unknown) => {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw fieldError(409, "code", DUPLICATE_CLASS_ERROR);
        }
        throw error;
      });
      return jsonCreated({ record: created });
    }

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
        throw fieldError(404, "studentId", "Cet étudiant n’est inscrit à aucun de vos cours.");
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
        throw fieldError(400, "url", "Le lien doit commencer par http:// ou https://.");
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
        if (!attendance) throw fieldError(404, "attendanceRecordId", "Cette absence est introuvable ou déjà justifiée.");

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
        throw fieldError(400, "entries", "La liste contient un étudiant non inscrit à ce cours ou des doublons.");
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
      const announcement = await prisma.$transaction(async (transaction) => {
        const created = await transaction.announcement.create({
          data: {
            title: data.title,
            body: data.details,
            category: data.category,
            createdById: session.user.id,
            departmentId: session.user.role === Role.DIRECTOR ? null : session.user.departmentId,
            publishedAt: new Date(),
          },
        });
        await notifyAnnouncementAudience(transaction, {
          departmentId: created.departmentId,
          targetRole: created.targetRole,
          excludeUserId: session.user.id,
          title: "Nouvelle annonce",
          body: created.title,
          href: "/annonces",
        });
        return created;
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
      const { company, ...offerData } = data;
      const departmentId = session.user.role === Role.DIRECTOR ? null : userDepartmentId(session);
      const offer = await prisma.$transaction(async (transaction) => {
        // L'entreprise n'est stockée qu'une fois : on réutilise celle qui existe déjà.
        const existingCompany = await transaction.company.findFirst({
          where: { name: { equals: company, mode: "insensitive" } },
          select: { id: true },
        });
        const companyId = existingCompany?.id ?? (await transaction.company.create({
          data: { name: company, sector: "Non précisé", location: offerData.location, departmentId },
          select: { id: true },
        })).id;
        return transaction.internshipOffer.create({
          data: {
            ...offerData,
            companyId,
            createdById: session.user.id,
            published: true,
            departmentId,
          },
        });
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
          value: z.number().min(0),
          maxValue: z.number().positive().max(100).default(20),
          coefficient: z.number().positive().max(20).default(1),
          comment: z.string().trim().max(1000).optional(),
        }).refine((value) => value.value <= value.maxValue, {
          path: ["value"],
          message: "La note obtenue ne peut pas dépasser la note maximale.",
        }),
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
      if (!enrollment) throw fieldError(400, "studentId", "Cet étudiant n’est pas inscrit à ce cours.");
      if (!exam) throw fieldError(400, "examId", "Cette évaluation ne correspond pas à ce cours.");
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
          academicClassId: z.string().uuid(),
          title: z.string().trim().min(3).max(180),
          type: z.enum(EXAM_TYPE_VALUES),
          examDate: dateOnlySchema,
          slot: slotSchema,
          roomId: z.string().uuid().optional(),
          professorIds: z.array(z.string().uuid()).max(20).default([]),
        }),
        input,
      );
      const examDate = parseExamDate(data.examDate);
      assertExamSlotIsNotInPast(data.examDate, data.slot);
      if (!canCreateExamType(session.user.role, data.type)) {
        throw fieldError(403, "type", "Seul le chef de département peut planifier un examen final ou un devoir surveillé.");
      }
      if (data.professorIds.length && !canAssignExamProctors(session.user.role)) {
        throw fieldError(403, "professorIds", "Seul le chef de département peut affecter les enseignants surveillants.");
      }
      const course = session.user.role === Role.PROFESSOR
        ? await requireCourse(session, data.courseId)
        : await requireDepartmentCourseManager(session, data.courseId);
      await assertRoomInDepartment(data.roomId, course.departmentId);
      const professorIds = [...new Set(data.professorIds)];
      const exam = await prisma.$transaction(async (transaction) => {
        await assertClassMatchesCourse(transaction, data.academicClassId, course);
        await assertExamHasNoConflict(transaction, {
          examDate,
          slot: data.slot,
          academicClassId: data.academicClassId,
          roomId: data.roomId,
          professorIds,
        });
        if (professorIds.length) {
          const assignments = await transaction.courseAssignment.findMany({
            where: { courseId: course.id, professorId: { in: professorIds } },
            select: { professorId: true },
          });
          if (assignments.length !== professorIds.length) {
            throw fieldError(400, "professorIds", "Les surveillants doivent être affectés au cours sélectionné.");
          }
        }
        const created = await transaction.exam.create({
          data: {
            courseId: course.id,
            academicClassId: data.academicClassId,
            createdById: session.user.id,
            title: data.title,
            type: data.type,
            examDate,
            slot: data.slot,
            roomId: data.roomId,
            status: "PUBLISHED",
          },
        });
        if (professorIds.length) {
          await transaction.examProctor.createMany({
            data: professorIds.map((professorId) => ({ examId: created.id, professorId })),
          });
        }
        await notifyStudentsInClass(transaction, {
          classId: data.academicClassId,
          title: "Nouvel examen planifié",
          body: `${data.title} · ${course.title} · ${data.examDate} · ${slotLabel(data.slot)}`,
          href: "/examens",
        });
        return created;
      });
      return jsonCreated({ record: exam });
    }

    if (resource === "salles") {
      requireRoles(session, Role.DIRECTOR);
      const data = parse(
        z.object({
          code: z.string().trim().min(1).max(40),
          buildingId: z.string().uuid().optional(),
          newBuilding: z.string().trim().min(2).max(100).optional(),
          capacity: z.number().int().min(1).max(5000),
        }),
        input,
      );
      if (!data.buildingId && !data.newBuilding) {
        throw fieldError(400, "buildingId", "Choisissez un bâtiment existant ou saisissez un nouveau bâtiment.");
      }
      if (data.buildingId && data.newBuilding) {
        throw fieldError(400, "newBuilding", "Choisissez un bâtiment existant OU saisissez un nouveau bâtiment, pas les deux.");
      }
      const room = await prisma.$transaction(async (transaction) => {
        let buildingId = data.buildingId;
        if (buildingId) {
          const building = await transaction.building.findUnique({ where: { id: buildingId }, select: { id: true } });
          if (!building) throw fieldError(400, "buildingId", "Ce bâtiment n’existe pas.");
        } else if (data.newBuilding) {
          const existing = await transaction.building.findFirst({
            where: { name: { equals: data.newBuilding, mode: "insensitive" } },
            select: { id: true },
          });
          buildingId = existing?.id ?? (await transaction.building.create({
            data: {
              name: data.newBuilding,
              code: `BAT-${randomUUID().slice(0, 8).toUpperCase()}`,
              campus: "ISET de Radès",
            },
            select: { id: true },
          })).id;
        }
        return transaction.room.create({
          data: { code: data.code, capacity: data.capacity, buildingId: buildingId as string },
        });
      });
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
          semesterId: z.string().uuid(),
          specialtyId: z.string().uuid(),
          departmentId: z.string().uuid().optional(),
          professorId: z.string().uuid().optional(),
        }),
        input,
      );
      const departmentId = session.user.role === Role.DIRECTOR ? data.departmentId : userDepartmentId(session);
      if (!departmentId) throw fieldError(400, "departmentId", "Choisissez le département du cours.");
      assertDepartmentScope(session, departmentId);
      const [semester, specialty] = await Promise.all([
        prisma.semester.findUnique({ where: { id: data.semesterId }, select: { id: true } }),
        prisma.specialty.findFirst({ where: { id: data.specialtyId, departmentId }, select: { id: true } }),
      ]);
      if (!semester) throw fieldError(400, "semesterId", "Ce semestre n’existe pas.");
      if (!specialty) throw fieldError(400, "specialtyId", "Cette filière n’appartient pas au département du cours.");
      const course = await prisma.$transaction(async (transaction) => {
        const created = await transaction.course.create({
          data: {
            code: data.code,
            title: data.title,
            description: data.description,
            credits: data.credits,
            semesterId: semester.id,
            specialtyId: specialty.id,
            departmentId,
          },
        });
        if (data.professorId) {
          const professor = await transaction.user.findFirst({
            where: { id: data.professorId, role: Role.PROFESSOR, departmentId },
            select: { id: true },
          });
          if (!professor) throw fieldError(400, "professorId", "Cet enseignant n’appartient pas au département du cours.");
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
      if (!professor) throw fieldError(400, "professorId", "Cet enseignant n’appartient pas au département du cours.");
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
          academicYearId: z.string().uuid(),
        }),
        input,
      );
      const course = await requireDepartmentCourseManager(session, data.courseId);
      const academicYear = await prisma.academicYear.findUnique({
        where: { id: data.academicYearId },
        select: { id: true },
      });
      if (!academicYear) throw fieldError(400, "academicYearId", "Cette année universitaire n’existe pas.");
      const student = await prisma.user.findFirst({
        where: {
          id: data.studentId,
          role: Role.STUDENT,
          departmentId: course.departmentId,
        },
        select: { id: true },
      });
      if (!student) throw fieldError(400, "studentId", "Cet étudiant n’appartient pas au département du cours.");
      const enrollment = await prisma.enrollment.create({
        data: {
          studentId: student.id,
          courseId: course.id,
          academicYearId: academicYear.id,
        },
      });
      return jsonCreated({ record: enrollment });
    }

    if (resource === "emploi-du-temps") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          courseId: z.string().uuid(),
          academicClassId: z.string().uuid(),
          roomId: z.string().uuid().nullable().optional(),
          weekday: z.number().int().min(1, WEEKDAY_ERROR).max(6, WEEKDAY_ERROR),
          slot: slotSchema,
          groupId: z.string().uuid().nullable().optional(),
          sessionType: z.enum(SESSION_TYPES).optional(),
        }),
        input,
      );
      const course = await requireDepartmentCourseManager(session, data.courseId);
      if (!isScheduleWeekdayAndSlotAllowed(data.weekday, data.slot)) {
        throw fieldError(
          400,
          data.weekday === 6 && data.slot >= 4 ? "slot" : "weekday",
          data.weekday === 6 && data.slot >= 4 ? SATURDAY_SESSION_ERROR : WEEKDAY_ERROR,
        );
      }
      await assertClassMatchesCourse(prisma, data.academicClassId, course);
      const group = await resolveScheduleGroup(course, data.groupId);
      if (data.groupId && !group) {
        throw fieldError(400, "groupId", "Choisissez un groupe de la classe sélectionnée.");
      }
      if (group && group.academicClassId !== data.academicClassId) {
        throw fieldError(400, "groupId", "Ce groupe n’appartient pas à la classe sélectionnée.");
      }
      const groupId = group?.id ?? null;
      const audienceClassId = group ? null : data.academicClassId;
      await assertRoomInDepartment(data.roomId, course.departmentId);
      await assertScheduleHasNoConflict({
        courseId: course.id,
        weekday: data.weekday,
        slot: data.slot,
        roomId: data.roomId,
        groupId,
        academicClassId: audienceClassId,
        groupAcademicClassId: group?.academicClassId ?? null,
      });
      const schedule = await prisma.$transaction(async (transaction) => {
        const created = await transaction.scheduleEntry.create({
          data: {
            courseId: course.id,
            createdById: session.user.id,
            roomId: data.roomId,
            weekday: data.weekday,
            slot: data.slot,
            groupId,
            academicClassId: audienceClassId,
            ...(data.sessionType ? { sessionType: data.sessionType } : {}),
          },
        });
        await notifyStudentsInClass(transaction, {
          classId: data.academicClassId,
          groupId,
          title: "Nouvelle séance planifiée",
          body: `${course.title} · ${WEEKDAY_LABELS[data.weekday]} · ${slotLabel(data.slot)} · ${group?.code ?? "GRP 1 + GRP 2"}`,
          href: "/emploi-du-temps",
        });
        return created;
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
          specialtyId: z.string().uuid(),
          academicYearId: z.string().uuid(),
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
      if (!departmentId) throw fieldError(400, "departmentId", "Choisissez le département du plan.");
      assertDepartmentScope(session, departmentId);
      const [planSpecialty, planYear] = await Promise.all([
        prisma.specialty.findFirst({ where: { id: data.specialtyId, departmentId }, select: { id: true } }),
        prisma.academicYear.findUnique({ where: { id: data.academicYearId }, select: { id: true } }),
      ]);
      if (!planSpecialty) throw fieldError(400, "specialtyId", "Cette filière n’appartient pas au département du plan.");
      if (!planYear) throw fieldError(400, "academicYearId", "Cette année universitaire n’existe pas.");
      const plan = await prisma.$transaction(async (transaction) => {
        const courses = await transaction.course.findMany({
          where: { id: { in: data.courses.map((entry) => entry.courseId) }, departmentId },
          select: { id: true },
        });
        if (courses.length !== new Set(data.courses.map((entry) => entry.courseId)).size) {
          throw fieldError(400, "courses", "Tous les cours doivent appartenir au département choisi.");
        }
        return transaction.studyPlan.create({
          data: {
            title: data.title,
            specialtyId: planSpecialty.id,
            academicYearId: planYear.id,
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

    if (resource === "classes") {
      requireRoles(session, Role.DEPARTMENT_HEAD);
      const data = parse(
        z.object({
          id: z.string().uuid(),
          code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9][A-Za-z0-9._ -]*$/).optional(),
          capacity: z.number().int().min(1).max(MAX_CLASS_CAPACITY).optional(),
        }).refine((value) => value.code !== undefined || value.capacity !== undefined, "Aucune modification n’a été fournie."),
        input,
      );
      const updated = await prisma.$transaction(async (transaction) => {
        await lockAcademicClass(transaction, data.id);
        const academicClass = await transaction.academicClass.findFirst({
          where: { id: data.id, specialty: { departmentId: userDepartmentId(session) } },
          include: { _count: { select: { students: true } } },
        });
        if (!academicClass) throw new ApiError(404, "Classe introuvable dans votre département.");
        if (data.capacity !== undefined && data.capacity < academicClass._count.students) {
          throw fieldError(
            400,
            "capacity",
            `Impossible : ${academicClass._count.students} étudiant(s) sont affectés à cette classe. La capacité doit être au moins ${academicClass._count.students}.`,
          );
        }
        if (data.code !== undefined && data.code !== academicClass.code) {
          const duplicate = await transaction.academicClass.findFirst({
            where: {
              specialtyId: academicClass.specialtyId,
              academicYearId: academicClass.academicYearId,
              code: { equals: data.code, mode: "insensitive" },
              id: { not: academicClass.id },
            },
            select: { id: true },
          });
          if (duplicate) throw fieldError(409, "code", DUPLICATE_CLASS_ERROR);
        }
        try {
          const result = await transaction.academicClass.update({
            where: { id: academicClass.id },
            data: {
              ...(data.code !== undefined ? { code: data.code } : {}),
              ...(data.capacity !== undefined ? { capacity: data.capacity } : {}),
            },
          });
          await transaction.auditLog.create({
            data: {
              actorId: session.user.id,
              action: "CLASS_UPDATED",
              resource: "ACADEMIC_CLASS",
              entityId: result.id,
              metadata: {
                ...(data.code !== undefined ? { code: result.code } : {}),
                ...(data.capacity !== undefined ? { capacity: result.capacity } : {}),
              },
            },
          });
          return result;
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw fieldError(409, "code", DUPLICATE_CLASS_ERROR);
          }
          throw error;
        }
      });
      return NextResponse.json({ record: updated });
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
          specialtyId: z.string().uuid().optional(),
          academicYearId: z.string().uuid().optional(),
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
      if (data.specialtyId) {
        const specialty = await prisma.specialty.findFirst({
          where: { id: data.specialtyId, departmentId: plan.departmentId },
          select: { id: true },
        });
        if (!specialty) throw fieldError(400, "specialtyId", "Cette filière n’appartient pas au département du plan.");
      }
      if (data.academicYearId) {
        const year = await prisma.academicYear.findUnique({ where: { id: data.academicYearId }, select: { id: true } });
        if (!year) throw fieldError(400, "academicYearId", "Cette année universitaire n’existe pas.");
      }
      const updated = await prisma.$transaction(async (transaction) => {
        if (data.courses) {
          const courseIds = data.courses.map((entry) => entry.courseId);
          const existingCourses = await transaction.course.findMany({
            where: { id: { in: courseIds }, departmentId: plan.departmentId },
            select: { id: true },
          });
          if (existingCourses.length !== new Set(courseIds).size) {
            throw fieldError(400, "courses", "Tous les cours doivent appartenir au département du plan.");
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
            ...(data.specialtyId !== undefined ? { specialtyId: data.specialtyId } : {}),
            ...(data.academicYearId !== undefined ? { academicYearId: data.academicYearId } : {}),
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
          semesterId: z.string().uuid().optional(),
          specialtyId: z.string().uuid().nullable().optional(),
        }).refine((value) => Object.keys(value).some((key) => key !== "id"), "Aucune modification n’a été fournie."),
        input,
      );
      const existingCourse = await requireDepartmentCourseManager(session, data.id);
      if (data.semesterId) {
        const semester = await prisma.semester.findUnique({ where: { id: data.semesterId }, select: { id: true } });
        if (!semester) throw fieldError(400, "semesterId", "Ce semestre n’existe pas.");
      }
      if (data.specialtyId) {
        const specialty = await prisma.specialty.findFirst({
          where: { id: data.specialtyId, departmentId: existingCourse.departmentId },
          select: { id: true },
        });
        if (!specialty) throw fieldError(400, "specialtyId", "Cette filière n’appartient pas au département du cours.");
      }
      const updated = await prisma.course.update({
        where: { id: data.id },
        data: {
          ...(data.code !== undefined ? { code: data.code } : {}),
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.credits !== undefined ? { credits: data.credits } : {}),
          ...(data.semesterId !== undefined ? { semesterId: data.semesterId } : {}),
          ...(data.specialtyId !== undefined ? { specialtyId: data.specialtyId } : {}),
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
          academicClassId: z.string().uuid().nullable().optional(),
          roomId: z.string().uuid().nullable().optional(),
          weekday: z.number().int().min(1, WEEKDAY_ERROR).max(6, WEEKDAY_ERROR).optional(),
          slot: slotSchema.optional(),
          groupId: z.string().uuid().nullable().optional(),
          sessionType: z.enum(SESSION_TYPES).optional(),
        })
          .refine((value) => Object.keys(value).some((key) => key !== "id"), "Aucune modification n’a été fournie."),
        input,
      );
      const entry = await prisma.scheduleEntry.findUnique({
        where: { id: data.id },
        include: { studentGroup: { select: { academicClassId: true } } },
      });
      if (!entry) throw new ApiError(404, "Séance introuvable.");
      const currentCourse = await requireDepartmentCourseManager(session, entry.courseId);
      if (!canManageCreatedContent(session, {
        createdById: entry.createdById,
        departmentId: currentCourse.departmentId,
      })) {
        throw new ApiError(403, "Vous ne pouvez modifier que les séances que vous avez créées ou celles de votre périmètre.");
      }
      const course = data.courseId
        ? await requireDepartmentCourseManager(session, data.courseId)
        : currentCourse;
      const roomId = data.roomId !== undefined ? data.roomId : entry.roomId;
      const requestedGroupId = data.groupId !== undefined ? data.groupId : entry.groupId;
      const group = await resolveScheduleGroup(course, requestedGroupId);
      if (requestedGroupId && !group) {
        throw fieldError(400, "groupId", "Choisissez un groupe de la classe sélectionnée.");
      }
      const academicClassId = data.academicClassId !== undefined
        ? data.academicClassId
        : entry.academicClassId ?? group?.academicClassId ?? null;
      if (!academicClassId) throw fieldError(400, "academicClassId", "Choisissez une classe pour cette séance.");
      await assertClassMatchesCourse(prisma, academicClassId, course);
      if (group && group.academicClassId !== academicClassId) {
        throw fieldError(400, "groupId", "Ce groupe n’appartient pas à la classe sélectionnée.");
      }
      const groupId = group?.id ?? null;
      const audienceClassId = group ? null : academicClassId;
      await assertRoomInDepartment(roomId, course.departmentId);
      const weekday = data.weekday ?? entry.weekday;
      const slot = data.slot ?? entry.slot;
      if (!isScheduleWeekdayAndSlotAllowed(weekday, slot)) {
        throw fieldError(
          400,
          weekday === 6 && slot >= 4 ? "slot" : "weekday",
          weekday === 6 && slot >= 4 ? SATURDAY_SESSION_ERROR : WEEKDAY_ERROR,
        );
      }
      await assertScheduleHasNoConflict({
        courseId: course.id,
        weekday,
        slot,
        roomId,
        groupId,
        academicClassId: audienceClassId,
        groupAcademicClassId: group?.academicClassId ?? null,
        excludeId: entry.id,
      });
      const sessionType = data.sessionType ?? entry.sessionType;
      const hasChanged =
        entry.courseId !== course.id ||
        entry.roomId !== roomId ||
        entry.weekday !== weekday ||
        entry.slot !== slot ||
        entry.groupId !== groupId ||
        entry.academicClassId !== audienceClassId ||
        entry.sessionType !== sessionType;
      const updated = await prisma.$transaction(async (transaction) => {
        const saved = await transaction.scheduleEntry.update({
          where: { id: entry.id },
          data: {
            courseId: course.id,
            roomId,
            weekday,
            slot,
            groupId,
            academicClassId: audienceClassId,
            sessionType,
          },
        });
        if (hasChanged) {
          const previousClassId = entry.academicClassId ?? entry.studentGroup?.academicClassId;
          const nextClassId = group?.academicClassId ?? academicClassId;
          const previousUserIds = previousClassId
            ? await getActiveStudentIdsInClass(transaction, {
                classId: previousClassId,
                groupId: entry.groupId,
              })
            : [];
          const nextUserIds = await getActiveStudentIdsInClass(transaction, {
            classId: nextClassId,
            groupId,
          });
          const nextUserIdSet = new Set(nextUserIds);
          await notifyUsers(transaction, {
            userIds: nextUserIds,
            title: "Séance mise à jour",
            body: `${course.title} · ${WEEKDAY_LABELS[weekday]} · ${slotLabel(slot)} · ${group?.code ?? "GRP 1 + GRP 2"}`,
            href: "/emploi-du-temps",
          });
          await notifyUsers(transaction, {
            userIds: previousUserIds.filter((userId) => !nextUserIdSet.has(userId)),
            title: "Séance retirée de votre groupe",
            body: `${currentCourse.title} n’est plus planifié pour votre groupe.`,
            href: "/emploi-du-temps",
          });
        }
        return saved;
      });
      return NextResponse.json({ record: updated });
    }

    if (resource === "examens") {
      requireRoles(session, Role.PROFESSOR, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const data = parse(
        z.object({
          id: z.string().uuid(),
          academicClassId: z.string().uuid().optional(),
          title: z.string().trim().min(3).max(180).optional(),
          type: z.enum(EXAM_TYPE_VALUES).optional(),
          examDate: dateOnlySchema.optional(),
          slot: slotSchema.optional(),
          roomId: z.string().uuid().nullable().optional(),
        }).refine((value) => Object.keys(value).some((key) => key !== "id"), "Aucune modification n’a été fournie."),
        input,
      );
      const exam = await prisma.exam.findUnique({
        where: { id: data.id },
        include: {
          course: { select: { departmentId: true } },
          proctors: { select: { professorId: true } },
        },
      });
      if (!exam) throw new ApiError(404, "Évaluation introuvable.");
      if (data.type && !canCreateExamType(session.user.role, data.type)) {
        throw fieldError(403, "type", "Seul le chef de département peut modifier un examen final ou un devoir surveillé.");
      }
      const course = session.user.role === Role.PROFESSOR
        ? await requireCourse(session, exam.courseId)
        : await requireDepartmentCourseManager(session, exam.courseId);
      if (session.user.role === Role.PROFESSOR) {
        if (exam.createdById !== session.user.id) {
          throw new ApiError(403, "Vous ne pouvez modifier que les évaluations que vous avez créées.");
        }
      }
      if (data.roomId) await assertRoomInDepartment(data.roomId, exam.course.departmentId);
      const examDate = data.examDate !== undefined ? parseExamDate(data.examDate) : exam.examDate;
      const slot = data.slot ?? exam.slot;
      const roomId = data.roomId !== undefined ? data.roomId : exam.roomId;
      const academicClassId = data.academicClassId ?? exam.academicClassId;
      if (
        data.examDate !== undefined ||
        data.slot !== undefined ||
        data.academicClassId !== undefined
      ) {
        assertExamSlotIsNotInPast(examDate.toISOString().slice(0, 10), slot);
      }
      const updated = await prisma.$transaction(async (transaction) => {
        if (academicClassId) {
          await assertClassMatchesCourse(transaction, academicClassId, course);
        }
        if (
          data.academicClassId !== undefined ||
          data.examDate !== undefined ||
          data.slot !== undefined ||
          data.roomId !== undefined
        ) {
          await assertExamHasNoConflict(transaction, {
            examDate,
            slot,
            academicClassId,
            roomId,
            professorIds: exam.proctors.map(({ professorId }) => professorId),
            excludeId: exam.id,
          });
        }
        const result = await transaction.exam.update({
          where: { id: exam.id },
          data: {
            academicClassId,
            ...(data.title !== undefined ? { title: data.title } : {}),
            ...(data.type !== undefined ? { type: data.type } : {}),
            examDate,
            slot,
            roomId,
          },
        });
        const hasChanged =
          exam.academicClassId !== academicClassId ||
          exam.title !== result.title ||
          exam.type !== result.type ||
          exam.examDate.toISOString().slice(0, 10) !== examDate.toISOString().slice(0, 10) ||
          exam.slot !== slot ||
          exam.roomId !== roomId;
        if (hasChanged) {
          if (exam.academicClassId && exam.academicClassId !== academicClassId) {
            await notifyStudentsInClass(transaction, {
              classId: exam.academicClassId,
              title: "Examen retiré de votre classe",
              body: `${exam.title} · ${course.title} n’est plus prévu pour votre classe.`,
              href: "/examens",
            });
          }
          if (academicClassId) {
            await notifyStudentsInClass(transaction, {
              classId: academicClassId,
              title: "Examen mis à jour",
              body: `${result.title} · ${course.title} · ${examDate.toISOString().slice(0, 10)} · ${slotLabel(slot)}`,
              href: "/examens",
            });
          }
        }
        return result;
      });
      return NextResponse.json({ record: updated });
    }

    if (resource === "documents" && session.user.role === Role.PROFESSOR) {
      const data = parse(
        z.object({
          id: z.string().uuid(),
          courseId: z.string().uuid().optional(),
          title: z.string().trim().min(3).max(180).optional(),
          details: z.string().trim().max(5000).optional(),
          url: z.string().url().max(2000).optional(),
          mediaType: z.string().trim().min(2).max(120).optional(),
        }).refine((value) => Object.keys(value).some((key) => key !== "id"), "Aucune modification n’a été fournie."),
        input,
      );
      const material = await prisma.learningMaterial.findUnique({ where: { id: data.id } });
      if (!material) throw new ApiError(404, "Support pédagogique introuvable.");
      if (material.uploadedById !== session.user.id) {
        throw new ApiError(403, "Vous ne pouvez modifier que les supports que vous avez publiés.");
      }
      await requireCourse(session, material.courseId);
      const courseId = data.courseId ?? material.courseId;
      await requireCourse(session, courseId);
      if (data.url) {
        const url = new URL(data.url);
        if (url.protocol !== "https:" && url.protocol !== "http:") {
          throw fieldError(400, "url", "Le lien doit commencer par http:// ou https://.");
        }
      }
      const updated = await prisma.learningMaterial.update({
        where: { id: material.id },
        data: {
          ...(data.courseId !== undefined ? { courseId: data.courseId } : {}),
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.details !== undefined ? { description: data.details } : {}),
          ...(data.url !== undefined ? { storageKey: data.url } : {}),
          ...(data.mediaType !== undefined ? { mediaType: data.mediaType } : {}),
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
      const contentChanged =
        (data.title !== undefined && data.title !== announcement.title) ||
        (data.details !== undefined && data.details !== announcement.body) ||
        (data.category !== undefined && data.category !== announcement.category);
      const wasPublished = announcement.publishedAt !== null;
      const publicationChanged =
        data.published !== undefined && data.published !== wasPublished;
      const updated = await prisma.$transaction(async (transaction) => {
        const saved = await transaction.announcement.update({
          where: { id: announcement.id },
          data: {
            ...(data.title !== undefined ? { title: data.title } : {}),
            ...(data.details !== undefined ? { body: data.details } : {}),
            ...(data.category !== undefined ? { category: data.category } : {}),
            ...(publicationChanged
              ? { publishedAt: data.published ? new Date() : null }
              : {}),
          },
        });
        if (publicationChanged || (contentChanged && wasPublished)) {
          const published = saved.publishedAt !== null;
          await notifyAnnouncementAudience(transaction, {
            departmentId: announcement.departmentId,
            targetRole: announcement.targetRole,
            excludeUserId: session.user.id,
            title: published
              ? wasPublished
                ? "Annonce mise à jour"
                : "Nouvelle annonce publiée"
              : "Annonce retirée",
            body: saved.title,
            href: "/annonces",
          });
        }
        return saved;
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
        throw fieldError(400, "value", "La note obtenue ne peut pas dépasser la note maximale.");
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
      const canManage = canManageCreatedContent(session, event);
      if (!canManage) {
        throw new ApiError(403, "Vous ne pouvez modifier que vos événements ou ceux de votre périmètre.");
      }
      if (data.status !== undefined) {
        requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
        if (event.status !== "PENDING") {
          throw new ApiError(409, "Cet événement a déjà été traité.");
        }
      } else {
        const canEditPending = event.status === "PENDING";
        const canEditPublishedAsManager =
          event.status === "PUBLISHED" &&
          event.createdById === session.user.id &&
          (session.user.role === Role.DEPARTMENT_HEAD || session.user.role === Role.DIRECTOR);
        if (!canEditPending && !canEditPublishedAsManager) {
          throw new ApiError(409, "Seul un événement en attente ou un événement publié par vous peut être modifié.");
        }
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
      const updated = await prisma.$transaction(async (transaction) => {
        let companyId = offer.companyId;
        if (data.company) {
          const existingCompany = await transaction.company.findFirst({
            where: { name: { equals: data.company, mode: "insensitive" } },
            select: { id: true },
          });
          companyId = existingCompany?.id ?? (await transaction.company.create({
            data: {
              name: data.company,
              sector: "Non précisé",
              location: data.location ?? offer.location,
              departmentId: offer.departmentId,
            },
            select: { id: true },
          })).id;
        }
        return transaction.internshipOffer.update({
          where: { id: offer.id },
          data: {
            ...(data.title !== undefined ? { title: data.title } : {}),
            companyId,
            ...(data.description !== undefined ? { description: data.description } : {}),
            ...(data.location !== undefined ? { location: data.location } : {}),
            ...(data.offerType !== undefined ? { offerType: data.offerType } : {}),
            ...(data.published !== undefined ? { published: data.published } : {}),
            ...(data.deadline !== undefined ? { deadline: data.deadline } : {}),
          },
        });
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

    if (resource === "classes") {
      requireRoles(session, Role.DEPARTMENT_HEAD);
      await prisma.$transaction(async (transaction) => {
        await lockAcademicClass(transaction, data.id);
        const academicClass = await transaction.academicClass.findFirst({
          where: { id: data.id, specialty: { departmentId: userDepartmentId(session) } },
          include: {
            groups: { select: { _count: { select: { scheduleEntries: true } } } },
            _count: { select: { students: true, scheduleEntries: true } },
          },
        });
        if (!academicClass) throw new ApiError(404, "Classe introuvable dans votre département.");
        if (academicClass._count.students > 0) {
          throw new ApiError(409, "Cette classe ne peut être supprimée que si aucun étudiant n’y est affecté.");
        }
        if (
          academicClass._count.scheduleEntries > 0 ||
          academicClass.groups.some((group) => group._count.scheduleEntries > 0)
        ) {
          throw new ApiError(409, "Cette classe ne peut pas être supprimée tant qu’une séance lui est affectée.");
        }
        await transaction.academicClass.delete({ where: { id: academicClass.id } });
        await transaction.auditLog.create({
          data: {
            actorId: session.user.id,
            action: "CLASS_DELETED",
            resource: "ACADEMIC_CLASS",
            entityId: academicClass.id,
            metadata: { code: academicClass.code },
          },
        });
      });
      return new NextResponse(null, { status: 204 });
    }

    if (resource === "emploi-du-temps") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const entry = await prisma.scheduleEntry.findUnique({
        where: { id: data.id },
        include: {
          course: { select: { departmentId: true, title: true } },
          studentGroup: { select: { academicClassId: true } },
          _count: { select: { attendanceSessions: true } },
        },
      });
      if (!entry) throw new ApiError(404, "Séance introuvable.");
      assertDepartmentScope(session, entry.course.departmentId);
      if (!canManageCreatedContent(session, {
        createdById: entry.createdById,
        departmentId: entry.course.departmentId,
      })) {
        throw new ApiError(403, "Vous ne pouvez supprimer que les séances que vous avez créées ou celles de votre périmètre.");
      }
      if (entry._count.attendanceSessions > 0) {
        throw new ApiError(409, "Cette séance est liée à des présences et ne peut pas être supprimée.");
      }
      await prisma.$transaction(async (transaction) => {
        const classId = entry.academicClassId ?? entry.studentGroup?.academicClassId;
        const userIds = classId
          ? await getActiveStudentIdsInClass(transaction, {
              classId,
              groupId: entry.groupId,
            })
          : [];
        await transaction.scheduleEntry.delete({ where: { id: entry.id } });
        await notifyUsers(transaction, {
          userIds,
          title: "Séance annulée",
          body: `${entry.course.title} · ${WEEKDAY_LABELS[entry.weekday]} · ${slotLabel(entry.slot)}`,
          href: "/emploi-du-temps",
        });
      });
      return new NextResponse(null, { status: 204 });
    }

    if (resource === "examens") {
      requireRoles(session, Role.PROFESSOR, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const exam = await prisma.exam.findUnique({
        where: { id: data.id },
        include: {
          course: { select: { departmentId: true, title: true } },
          _count: { select: { grades: true } },
        },
      });
      if (!exam) throw new ApiError(404, "Évaluation introuvable.");
      if (session.user.role === Role.PROFESSOR) {
        await requireCourse(session, exam.courseId);
        if (exam.createdById !== session.user.id) {
          throw new ApiError(403, "Vous ne pouvez supprimer que les évaluations que vous avez créées.");
        }
      } else {
        await requireDepartmentCourseManager(session, exam.courseId);
      }
      if (exam._count.grades > 0) {
        throw new ApiError(409, "Cette évaluation est liée à des notes et ne peut pas être supprimée.");
      }
      await prisma.$transaction(async (transaction) => {
        if (exam.academicClassId) {
          await notifyStudentsInClass(transaction, {
            classId: exam.academicClassId,
            title: "Examen annulé",
            body: `${exam.title} · ${exam.course.title}`,
            href: "/examens",
          });
        }
        await transaction.exam.delete({ where: { id: exam.id } });
      });
      return new NextResponse(null, { status: 204 });
    }

    if (resource === "documents" && session.user.role === Role.PROFESSOR) {
      const material = await prisma.learningMaterial.findUnique({ where: { id: data.id } });
      if (!material) throw new ApiError(404, "Support pédagogique introuvable.");
      if (material.uploadedById !== session.user.id) {
        throw new ApiError(403, "Vous ne pouvez supprimer que les supports que vous avez publiés.");
      }
      await requireCourse(session, material.courseId);
      await prisma.learningMaterial.delete({ where: { id: material.id } });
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
      requireRoles(session, Role.PROFESSOR, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const announcement = await prisma.announcement.findUnique({ where: { id: data.id } });
      if (!announcement) throw new ApiError(404, "Annonce introuvable.");
      if (!canManageCreatedContent(session, announcement)) {
        throw new ApiError(403, "Vous ne pouvez supprimer que vos annonces ou celles de votre périmètre.");
      }
      await prisma.$transaction(async (transaction) => {
        if (announcement.publishedAt) {
          await notifyAnnouncementAudience(transaction, {
            departmentId: announcement.departmentId,
            targetRole: announcement.targetRole,
            excludeUserId: session.user.id,
            title: "Annonce retirée",
            body: announcement.title,
            href: "/annonces",
          });
        }
        await transaction.announcement.delete({ where: { id: announcement.id } });
      });
      return new NextResponse(null, { status: 204 });
    }

    if (resource === "evenements") {
      requireRoles(session, Role.STUDENT, Role.PROFESSOR, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const event = await prisma.universityEvent.findUnique({ where: { id: data.id } });
      if (!event) throw new ApiError(404, "Événement introuvable.");
      if (!canManageCreatedContent(session, event)) {
        throw new ApiError(403, "Vous ne pouvez supprimer que vos événements ou ceux de votre périmètre.");
      }
      const mayDelete = event.status === "PENDING"
        ? event.createdById === session.user.id
        : session.user.role === Role.DEPARTMENT_HEAD || session.user.role === Role.DIRECTOR;
      if (!mayDelete) {
        throw new ApiError(409, "Une proposition en attente ne peut être supprimée que par son auteur.");
      }
      await prisma.universityEvent.delete({ where: { id: event.id } });
      return new NextResponse(null, { status: 204 });
    }

    if (resource === "offres") {
      requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const offer = await prisma.internshipOffer.findUnique({
        where: { id: data.id },
        include: { _count: { select: { applications: true } } },
      });
      if (!offer) throw new ApiError(404, "Offre introuvable.");
      if (!canManageCreatedContent(session, offer)) {
        throw new ApiError(403, "Cette offre ne relève pas de votre périmètre.");
      }
      if (offer._count.applications > 0) {
        throw new ApiError(409, "Cette offre a déjà reçu des candidatures et ne peut pas être supprimée.");
      }
      await prisma.internshipOffer.delete({ where: { id: offer.id } });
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
