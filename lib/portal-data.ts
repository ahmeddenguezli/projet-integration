import {
  ApplicationStatus,
  AttendanceStatus,
  RequestStatus,
  Role,
  type Prisma,
} from "@prisma/client";
import { ApiError } from "@/lib/api-response";
import {
  courseScope,
  departmentScope,
  documentScope,
  requestScope,
  requireRoles,
  userDepartmentId,
} from "@/lib/authorization";
import type { AuthenticatedSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { studentTrack } from "@/lib/academic-track";
import { canManageCreatedContent } from "@/lib/creator-permissions";
import { getServiceHref, serviceGroups } from "@/lib/services";
import { slotLabel } from "@/lib/time-slots";

export type PortalRecord = {
  id: string;
  title: string;
  detail: string;
  date: string;
  status: string;
  category: string;
  href?: string;
  canEdit?: boolean;
  canDelete?: boolean;
  deleteBlockedReason?: string;
  editValues?: Record<string, string | number | boolean | null>;
};

const dayLabels = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

function dateLabel(date: Date | null | undefined) {
  if (!date) return "Non renseignée";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Date sans heure (colonne @db.Date) : toujours lue en UTC pour éviter tout décalage de jour. */
function dayLabel(date: Date) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function startOfTodayUtc() {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

function requestStatusLabel(status: RequestStatus) {
  const labels: Record<RequestStatus, string> = {
    PENDING: "En attente",
    IN_REVIEW: "En cours d’examen",
    APPROVED: "Approuvée",
    REJECTED: "Refusée",
    NEEDS_INFO: "À compléter",
  };
  return labels[status];
}

function applicationStatusLabel(status: ApplicationStatus) {
  const labels: Record<ApplicationStatus, string> = {
    SUBMITTED: "Soumise",
    IN_REVIEW: "En cours",
    ACCEPTED: "Acceptée",
    REJECTED: "Refusée",
    WITHDRAWN: "Retirée",
  };
  return labels[status];
}

function record(
  id: string,
  title: string,
  detail: string,
  date: string,
  status: string,
  category: string,
  permissions?: Pick<PortalRecord, "canEdit" | "canDelete" | "deleteBlockedReason" | "editValues">,
): PortalRecord {
  return { id, title, detail, date, status, category, ...permissions };
}

function assertManagementPage(session: AuthenticatedSession, resource: string) {
  const departmentManagement = [
    "gestion-academique",
    "validations",
    "departements",
    "inscriptions",
    "indicateurs",
    "groupes",
    "semestres",
    "annees",
    "specialites",
    "batiments",
  ];
  if (departmentManagement.includes(resource)) {
    requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
  }
  if (resource === "etudiants") {
    requireRoles(session, Role.PROFESSOR, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
  }
}

export async function loadPortalData(
  resource: string,
  session: AuthenticatedSession,
  searchParams?: URLSearchParams,
) {
  assertManagementPage(session, resource);
  const user = session.user;

  async function requireCourse(courseId: string) {
    const course = await prisma.course.findFirst({
      where: { id: courseId, ...courseScope(session) },
      select: { id: true },
    });
    if (!course) throw new ApiError(404, "Cours introuvable dans votre périmètre.");
  }

  async function requireDepartmentCourse(courseId: string) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, departmentId: true },
    });
    if (!course) throw new ApiError(404, "Cours introuvable.");
    if (session.user.role !== Role.DIRECTOR && course.departmentId !== userDepartmentId(session)) {
      throw new ApiError(403, "Ce cours ne relève pas de votre département.");
    }
  }

  switch (resource) {
    case "profile": {
      const profile = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
        include: {
          department: true,
          academicClass: { include: { academicYear: true, specialty: true } },
          studentGroup: true,
          specialty: true,
        },
      });
      const track = studentTrack(profile);
      return {
        profile: {
          id: profile.id,
          name: profile.name,
          email: profile.email,
          role: profile.role,
          studentNumber: profile.studentNumber,
          staffNumber: profile.staffNumber,
          phone: profile.phone,
          address: profile.address,
          ...track,
          department: profile.department?.name ?? "ISET de Radès",
          specialty: profile.specialty?.name ?? null,
          academicClass: profile.academicClass
            ? `${profile.academicClass.code} · ${profile.academicClass.academicYear.label}`
            : null,
          studentGroup: profile.studentGroup?.code ?? null,
        },
        records: [
          record(profile.id, profile.name, profile.role, "Compte actif", "Actif", "Personnel"),
          ...(profile.studentNumber
            ? [record(profile.id, "Identifiant étudiant", profile.studentNumber, track.program ?? "", "Vérifié", "Scolarité")]
            : []),
          ...(profile.staffNumber
            ? [record(profile.id, "Identifiant professionnel", profile.staffNumber, profile.department?.name ?? "", "Vérifié", "Scolarité")]
            : []),
          record(profile.id, "Coordonnées", [profile.email, profile.phone].filter(Boolean).join(" · ") || "Aucune coordonnée secondaire", "Profil", profile.phone ? "À jour" : "À compléter", "Personnel"),
          ...(profile.address ? [record(profile.id, "Adresse", profile.address, "Profil", "À jour", "Personnel")] : []),
          ...(profile.specialty ? [record(profile.id, "Spécialité", profile.specialty.name, profile.department?.name ?? "", "Affectée", "Scolarité")] : []),
          ...(profile.academicClass
            ? [record(profile.id, "Classe et groupe", `${profile.academicClass.code} · ${track.groupName ?? "Groupe à confirmer"}`, profile.academicClass.academicYear.label, "Inscrit", "Scolarité")]
            : []),
        ],
      };
    }

    case "cours": {
      const courses = await prisma.course.findMany({
        where: courseScope(session),
        include: {
          department: true,
          specialty: true,
          semesterRef: { include: { academicYear: true } },
          assignments: { include: { professor: true } },
          _count: { select: { enrollments: true, materials: true } },
        },
        orderBy: [{ semesterRef: { number: "asc" } }, { title: "asc" }],
      });
      return {
        records: courses.map((course) =>
          record(
            course.id,
            course.title,
            `${course.code} · ${course.assignments.map((item) => item.professor.name).join(", ") || course.department.name} · ${course.specialty?.name ?? course.department.name} · ${course.credits} crédits · Coef. ${course.coefficient.toString()} · ${course._count.enrollments} étudiant(s) · ${course._count.materials} ressource(s)`,
            `Semestre ${course.semesterRef.number} · ${course.semesterRef.academicYear.label}`,
            "Actif",
            course.specialty?.name ?? "Cours",
          ),
        ),
      };
    }

    case "emploi-du-temps": {
      const entries = await prisma.scheduleEntry.findMany({
        where: {
          course: courseScope(session),
          ...(user.role === Role.STUDENT
            ? {
                OR: [
                  ...(user.groupId ? [{ groupId: user.groupId }] : []),
                ...(user.academicClassId ? [{ academicClassId: user.academicClassId }] : []),
                { groupId: null, academicClassId: null },
                ],
              }
            : {}),
        },
        include: {
          course: { include: { assignments: { include: { professor: true } } } },
          room: { include: { buildingRef: true } },
          studentGroup: {
            include: { academicClass: { select: { id: true, code: true } } },
          },
          academicClass: { select: { code: true } },
          _count: { select: { attendanceSessions: true } },
        },
        orderBy: [{ weekday: "asc" }, { slot: "asc" }],
      });
      return {
        records: entries.map((entry) =>
          record(
            entry.id,
            entry.course.title,
            `${entry.sessionType} · ${entry.course.assignments.map((item) => item.professor.name).join(", ") || "Enseignant à confirmer"} · ${entry.room?.code ?? "Salle à confirmer"}${entry.room ? ` · ${entry.room.buildingRef.name}` : ""} · ${entry.academicClass ? `Classe ${entry.academicClass.code} · GRP 1 + GRP 2` : entry.studentGroup ? `Classe ${entry.studentGroup.academicClass.code} · ${entry.studentGroup.code}` : "Tous les étudiants du cours"}`,
            `${dayLabels[entry.weekday] ?? "Jour à confirmer"} · ${slotLabel(entry.slot)}`,
            "Confirmé",
            entry.sessionType,
            {
              canEdit:
                (user.role === Role.DEPARTMENT_HEAD || user.role === Role.DIRECTOR) &&
                canManageCreatedContent(session, {
                  createdById: entry.createdById,
                  departmentId: entry.course.departmentId,
                }),
              canDelete:
                (user.role === Role.DEPARTMENT_HEAD || user.role === Role.DIRECTOR) &&
                entry._count.attendanceSessions === 0 &&
                canManageCreatedContent(session, {
                  createdById: entry.createdById,
                  departmentId: entry.course.departmentId,
                }),
              deleteBlockedReason: entry._count.attendanceSessions > 0
                ? "Des présences sont enregistrées pour cette séance."
                : undefined,
              editValues: {
                courseId: entry.courseId,
                weekday: entry.weekday,
                slot: entry.slot,
                sessionType: entry.sessionType,
                groupId: entry.groupId,
                academicClassId: entry.academicClassId ?? entry.studentGroup?.academicClass.id ?? null,
                roomId: entry.roomId,
              },
            },
          ),
        ),
      };
    }

    case "examens": {
      const exams = await prisma.exam.findMany({
        where: {
          course: courseScope(session),
          ...(user.role === Role.STUDENT
            ? {
                OR: [
                  ...(user.academicClassId ? [{ academicClassId: user.academicClassId }] : []),
                  { academicClassId: null },
                ],
              }
            : {}),
        },
        include: {
          course: { include: { specialty: true } },
          academicClass: { select: { code: true } },
          room: true,
          proctors: { include: { professor: { select: { name: true } } } },
          _count: { select: { grades: true } },
        },
        orderBy: [{ examDate: "asc" }, { slot: "asc" }],
      });
      return {
        records: exams.map((exam) =>
          record(
            exam.id,
            exam.title,
            `${exam.course.title} · ${exam.academicClass?.code ?? exam.course.specialty?.name ?? ""} · ${exam.room?.code ?? "Salle à confirmer"}${exam.proctors.length ? ` · Surveillant(s) : ${exam.proctors.map(({ professor }) => professor.name).join(", ")}` : ""}`,
            `${dayLabel(exam.examDate)} · ${slotLabel(exam.slot)}`,
            exam.status === "PUBLISHED" ? "Publié" : exam.status,
            exam.type,
            {
              canEdit: canManageCreatedContent(session, {
                createdById: exam.createdById,
                departmentId: exam.course.departmentId,
              }),
              canDelete:
                exam._count.grades === 0 &&
                canManageCreatedContent(session, {
                  createdById: exam.createdById,
                  departmentId: exam.course.departmentId,
                }),
              deleteBlockedReason:
                exam._count.grades > 0
                  ? "Des notes sont enregistrées pour cette évaluation."
                  : undefined,
              editValues: {
                title: exam.title,
                courseId: exam.courseId,
                courseTitle: exam.course.title,
                academicClassId: exam.academicClassId,
                type: exam.type,
                examDate: exam.examDate.toISOString().slice(0, 10),
                slot: exam.slot,
                roomId: exam.roomId,
              },
            },
          ),
        ),
      };
    }

    case "classes": {
      const courseId = searchParams?.get("courseId");
      let where: Prisma.AcademicClassWhereInput;
      if (courseId) {
        requireRoles(session, Role.PROFESSOR, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
        const course = await prisma.course.findFirst({
          where: { id: courseId, ...courseScope(session) },
          select: { id: true, departmentId: true, specialtyId: true, semesterId: true },
        });
        if (!course) throw new ApiError(404, "Cours introuvable dans votre périmètre.");
        where = {
          specialty: {
            departmentId: course.departmentId,
            ...(course.specialtyId ? { id: course.specialtyId } : {}),
          },
          academicYear: { semesters: { some: { id: course.semesterId } } },
        };
      } else {
        requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
        where = user.role === Role.DIRECTOR
          ? {}
          : { specialty: { departmentId: userDepartmentId(session) } };
      }

      const classes = await prisma.academicClass.findMany({
        where,
        include: {
          specialty: true,
          academicYear: true,
          groups: { select: { _count: { select: { scheduleEntries: true } } } },
          _count: { select: { students: true, scheduleEntries: true } },
        },
        orderBy: [{ specialty: { code: "asc" } }, { yearLevel: "asc" }, { code: "asc" }],
      });
      return {
        records: classes.map((academicClass) => {
          const hasSessions =
            academicClass._count.scheduleEntries > 0 ||
            academicClass.groups.some((group) => group._count.scheduleEntries > 0);
          return record(
            academicClass.id,
            academicClass.code,
            `${academicClass.specialty.name} · ${academicClass.academicYear.label} · ${academicClass._count.students}/${academicClass.capacity} étudiant(s)`,
            `Niveau ${academicClass.yearLevel} · Capacité ${academicClass.capacity}`,
            academicClass._count.students >= academicClass.capacity ? "Complète" : "Disponible",
            academicClass.specialty.code,
            !courseId && (user.role === Role.DEPARTMENT_HEAD || user.role === Role.DIRECTOR)
              ? {
                  canEdit: true,
                  canDelete: academicClass._count.students === 0 && !hasSessions,
                  deleteBlockedReason:
                    academicClass._count.students > 0
                      ? "Une classe ne peut être supprimée que si aucun étudiant n’y est affecté."
                      : hasSessions
                        ? "Cette classe ne peut pas être supprimée tant qu’une séance lui est affectée."
                        : undefined,
                  editValues: {
                    code: academicClass.code,
                    capacity: academicClass.capacity,
                    studentCount: academicClass._count.students,
                    specialtyId: academicClass.specialtyId,
                    academicYearId: academicClass.academicYearId,
                  },
                }
              : undefined,
          );
        }),
      };
    }

    case "notes": {
      const [grades, deliberations] = await Promise.all([
        prisma.grade.findMany({
          where:
            user.role === Role.STUDENT
              ? { studentId: user.id, published: true }
              : { course: courseScope(session) },
          include: { course: true, exam: true, student: true, enteredBy: true },
          orderBy: { updatedAt: "desc" },
        }),
        user.role === Role.STUDENT || user.role === Role.DEPARTMENT_HEAD || user.role === Role.DIRECTOR
          ? prisma.academicDeliberation.findMany({
              where:
                user.role === Role.STUDENT
                  ? { studentId: user.id }
                  : user.role === Role.DIRECTOR
                    ? {}
                    : { student: { departmentId: userDepartmentId(session) } },
              include: { student: true, semesterRef: { include: { academicYear: true } } },
              orderBy: [
                { semesterRef: { academicYear: { startsAt: "desc" } } },
                { semesterRef: { number: "asc" } },
              ],
            })
          : Promise.resolve([]),
      ]);
      return {
        records: [
          ...grades.map((grade) =>
            record(
              grade.id,
              `${grade.course.title}${grade.exam ? ` · ${grade.exam.title}` : ""}`,
              `${user.role === Role.STUDENT ? grade.enteredBy.name : grade.student.name} · Coef. ${grade.coefficient.toString()} · ${grade.value.toString()} / ${grade.maxValue.toString()}`,
              dateLabel(grade.updatedAt),
              grade.published ? "Publié" : "À valider",
              grade.exam?.type ?? "Évaluation",
            ),
          ),
          ...deliberations.map((deliberation) =>
            record(
              deliberation.id,
              `Délibération · Semestre ${deliberation.semesterRef.number} · ${deliberation.semesterRef.academicYear.label}`,
              `${deliberation.student.name} · ${deliberation.comment ?? "Décision académique"}`,
              dateLabel(deliberation.deliberatedAt),
              deliberation.decision,
              `Moyenne ${deliberation.average.toString()} / 20`,
            ),
          ),
        ],
      };
    }

    case "absences": {
      const where: Prisma.AttendanceRecordWhereInput =
        user.role === Role.STUDENT
          ? {
              studentId: user.id,
              status: { in: [AttendanceStatus.ABSENT, AttendanceStatus.EXCUSED] },
            }
          : user.role === Role.PROFESSOR
            ? { session: { course: { assignments: { some: { professorId: user.id } } } } }
            : user.role === Role.DEPARTMENT_HEAD
              ? { session: { course: { departmentId: userDepartmentId(session) } } }
              : {};
      const absences = await prisma.attendanceRecord.findMany({
        where,
        include: {
          student: true,
          session: { include: { course: true, createdBy: true } },
          justificationRequest: true,
        },
        orderBy: { session: { startsAt: "desc" } },
      });
      return {
        records: absences.map((absence) =>
          record(
            absence.id,
            `${absence.session.course.title} · ${absence.student.name}`,
            `${absence.session.createdBy.name} · ${absence.note ?? absence.session.topic ?? "Séance"}${absence.justificationRequest ? ` · Justificatif ${absence.justificationRequest.status.replaceAll("_", " ").toLocaleLowerCase("fr")}` : ""}`,
            dateLabel(absence.session.startsAt),
            absence.status === "EXCUSED"
              ? "Justifiée"
              : absence.status === "ABSENT"
                ? absence.justificationRequest
                  ? "Justificatif en attente"
                  : "À justifier"
                : absence.status,
            absence.status,
          ),
        ),
      };
    }

    case "demandes":
    case "validations": {
      const requests = await prisma.onlineRequest.findMany({
        where:
          resource === "validations"
            ? user.role === Role.DIRECTOR
              ? {}
              : { departmentId: userDepartmentId(session) }
            : requestScope(session),
        include: { owner: true, department: true },
        orderBy: { createdAt: "desc" },
      });
      return {
        records: requests.map((request) =>
          record(
            request.id,
            request.title,
            `${request.owner.name} · ${request.department?.name ?? "Scolarité"} · ${request.details}`,
            dateLabel(request.createdAt),
            requestStatusLabel(request.status),
            request.type,
          ),
        ),
      };
    }

    case "reclamations": {
      requireRoles(session, Role.STUDENT, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const complaints = await prisma.complaint.findMany({
        where:
          user.role === Role.STUDENT
            ? { ownerId: user.id }
            : user.role === Role.DIRECTOR
              ? {}
              : { departmentId: userDepartmentId(session) },
        include: { owner: true, department: true },
        orderBy: { createdAt: "desc" },
      });
      return {
        records: complaints.map((complaint) =>
          record(
            complaint.id,
            complaint.subject,
            `${complaint.owner.name} · ${complaint.department?.name ?? "Scolarité"} · ${complaint.details}`,
            dateLabel(complaint.createdAt),
            requestStatusLabel(complaint.status),
            "Réclamation",
          ),
        ),
      };
    }

    case "documents": {
      if (user.role === Role.PROFESSOR) {
        const materials = await prisma.learningMaterial.findMany({
          where: { course: courseScope(session) },
          include: { course: true },
          orderBy: { createdAt: "desc" },
        });
        return {
          records: materials.map((material) => ({
            ...record(
              material.id,
              material.title,
              `${material.course.title} · ${material.description ?? material.mediaType}`,
              dateLabel(material.createdAt),
              "Disponible",
              "Support pédagogique",
              {
                canEdit: material.uploadedById === user.id,
                canDelete: material.uploadedById === user.id,
                editValues: {
                  courseId: material.courseId,
                  courseTitle: material.course.title,
                  title: material.title,
                  details: material.description,
                  url: material.storageKey,
                  mediaType: material.mediaType,
                },
              },
            ),
            href: material.storageKey,
          })),
        };
      }

      const [documents, requests] = await Promise.all([
        prisma.document.findMany({
          where: documentScope(session),
          orderBy: { createdAt: "desc" },
        }),
        prisma.onlineRequest.findMany({
          where: { ...requestScope(session), type: { in: ["DOCUMENT", "CERTIFICATE"] } },
          orderBy: { createdAt: "desc" },
        }),
      ]);
      return {
        records: [
          ...documents.map((document) =>
            record(document.id, document.title, document.mediaType ?? document.category, dateLabel(document.createdAt), document.status, document.category),
          ),
          ...requests.map((request) =>
            record(request.id, request.title, request.details, dateLabel(request.createdAt), requestStatusLabel(request.status), request.type),
          ),
        ],
      };
    }

    case "offres":
    case "stages":
    case "applications": {
      if (resource === "applications") {
        requireRoles(session, Role.STUDENT, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      }

      if (resource === "stages" || resource === "applications") {
        const [applications, internshipRequests] = await Promise.all([
          prisma.internshipApplication.findMany({
            where: user.role === Role.STUDENT
              ? { studentId: user.id }
              : user.role === Role.DIRECTOR
                ? {}
                : {
                    OR: [
                      { offer: { departmentId: userDepartmentId(session) } },
                      {
                        AND: [
                          { offer: { departmentId: null } },
                          { student: { departmentId: userDepartmentId(session) } },
                        ],
                      },
                    ],
                  },
            include: { offer: { include: { companyRef: true } }, student: true },
            orderBy: { createdAt: "desc" },
          }),
          resource === "stages" && user.role === Role.STUDENT
            ? prisma.onlineRequest.findMany({
                where: { ownerId: user.id, type: "INTERNSHIP" },
                orderBy: { createdAt: "desc" },
              })
            : Promise.resolve([]),
        ]);
        return {
          records: [
            ...applications.map((application) =>
              record(
                application.id,
                `${application.offer.title} · ${application.offer.companyRef.name}`,
                `${application.offer.location} · ${application.offer.offerType}${user.role === Role.STUDENT ? "" : ` · ${application.student.name}`}`,
                dateLabel(application.createdAt),
                applicationStatusLabel(application.status),
                application.offer.offerType,
              ),
            ),
            ...internshipRequests.map((request) =>
              record(request.id, request.title, request.details, dateLabel(request.createdAt), requestStatusLabel(request.status), "Demande de stage"),
            ),
          ],
        };
      }

      const offers = await prisma.internshipOffer.findMany({
        where:
          user.role === Role.STUDENT
            ? { published: true, OR: [{ deadline: null }, { deadline: { gte: new Date() } }] }
            : user.role === Role.DIRECTOR
              ? {}
              : { departmentId: userDepartmentId(session) },
        include: {
          companyRef: true,
          _count: { select: { applications: true } },
        },
        orderBy: { createdAt: "desc" },
      });
      return {
        records: offers.map((offer) =>
          record(
            offer.id,
            `${offer.title} · ${offer.companyRef.name}`,
            `${offer.location} · ${offer.description}`,
            dateLabel(offer.createdAt),
            offer.published ? "Publié" : "Brouillon",
            offer.offerType,
            {
              canEdit:
                (user.role === Role.DEPARTMENT_HEAD || user.role === Role.DIRECTOR) &&
                canManageCreatedContent(session, {
                  createdById: offer.createdById,
                  departmentId: offer.departmentId,
                }),
              canDelete:
                (user.role === Role.DEPARTMENT_HEAD || user.role === Role.DIRECTOR) &&
                offer._count.applications === 0 &&
                canManageCreatedContent(session, {
                  createdById: offer.createdById,
                  departmentId: offer.departmentId,
                }),
              deleteBlockedReason:
                offer._count.applications > 0
                  ? "Des candidatures sont liées à cette offre."
                  : undefined,
              editValues: {
                title: offer.title,
                company: offer.companyRef.name,
                details: offer.description,
                location: offer.location,
                offerType: offer.offerType,
                deadline: offer.deadline?.toISOString().slice(0, 10) ?? "",
              },
            },
          ),
        ),
      };
    }

    case "annonces": {
      const canReview = user.role === Role.DEPARTMENT_HEAD || user.role === Role.DIRECTOR;
      const announcements = await prisma.announcement.findMany({
        where: {
          AND: [
            canReview ? {} : { publishedAt: { not: null } },
            user.role === Role.DIRECTOR
              ? {}
              : { OR: [{ departmentId: null }, { departmentId: userDepartmentId(session) }] },
            { OR: [{ targetRole: null }, { targetRole: user.role }] },
          ],
        },
        include: { createdBy: true, department: true },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      });
      return {
        records: announcements.map((announcement) =>
          record(
            announcement.id,
            announcement.title,
            `${announcement.createdBy.name} · ${announcement.department?.name ?? "ISET de Radès"} · ${announcement.body}`,
            dateLabel(announcement.publishedAt ?? announcement.createdAt),
            announcement.publishedAt ? "Publié" : "Brouillon",
            announcement.category,
            {
              canEdit: canManageCreatedContent(session, announcement),
              canDelete: canManageCreatedContent(session, announcement),
              editValues: {
                title: announcement.title,
                details: announcement.body,
                category: announcement.category,
              },
            },
          ),
        ),
      };
    }

    case "messagerie":
    case "messagerie-professionnelle": {
      const conversations = await prisma.conversation.findMany({
        where: { participants: { some: { userId: user.id } } },
        include: {
          participants: { include: { user: true } },
          messages: { include: { sender: true }, orderBy: { createdAt: "desc" }, take: 1 },
        },
        orderBy: { updatedAt: "desc" },
      });
      return {
        records: conversations.map((conversation) => {
          const lastMessage = conversation.messages[0];
          const otherParticipants = conversation.participants
            .filter((participant) => participant.userId !== user.id)
            .map((participant) => participant.user.name);
          return record(
            conversation.id,
            `${conversation.subject} · ${otherParticipants.join(", ")}`,
            lastMessage ? `${lastMessage.sender.name} : ${lastMessage.body}` : "Aucun message",
            dateLabel(lastMessage?.createdAt ?? conversation.createdAt),
            "Conversation",
            "Messagerie",
          );
        }),
      };
    }

    case "bibliotheque": {
      const items = await prisma.libraryItem.findMany({
        include: { loans: { where: { status: { in: ["BORROWED", "APPROVED"] } } } },
        orderBy: { title: "asc" },
      });
      return {
        records: items.map((item) => {
          const available = Math.max(0, item.totalCopies - item.loans.length);
          return record(
            item.id,
            `${item.title} · ${item.author}`,
            `${item.callNumber} · ${item.location} · ${available} exemplaire(s) disponible(s)`,
            item.isbn ?? "ISBN non renseigné",
            available > 0 ? "Disponible" : "Emprunté",
            "Ouvrage",
          );
        }),
      };
    }

    case "plans-etudes": {
      const plans = await prisma.studyPlan.findMany({
        where: {
          ...(user.role === Role.DIRECTOR ? {} : { departmentId: userDepartmentId(session) }),
          ...(user.specialtyId ? { specialtyId: user.specialtyId } : {}),
        },
        include: {
          academicYearRef: true,
          courses: { include: { course: true }, orderBy: { semester: "asc" } },
        },
        orderBy: [{ academicYearRef: { startsAt: "desc" } }, { title: "asc" }],
      });
      return {
        records: plans.flatMap((plan) =>
          plan.courses.map((entry) =>
            record(
              entry.id,
              `${plan.title} · ${entry.course.title}`,
              `${entry.course.code} · ${entry.course.credits} crédits · ${entry.required ? "Obligatoire" : "Optionnel"}`,
              plan.academicYearRef.label,
              "Actif",
              `Semestre ${entry.semester}`,
            ),
          ),
        ),
      };
    }

    case "evenements":
    case "calendrier": {
      const [events, calendarEntries] = await Promise.all([
        prisma.universityEvent.findMany({
          where:
            user.role === Role.DIRECTOR
              ? {}
              : user.role === Role.DEPARTMENT_HEAD
                ? { OR: [{ status: "PUBLISHED" }, { departmentId: userDepartmentId(session) }] }
                : { status: "PUBLISHED" },
          include: { createdBy: true, department: true },
          orderBy: { startsAt: "asc" },
        }),
        prisma.academicCalendarEntry.findMany({
          where:
            user.role === Role.DIRECTOR
              ? {}
              : { OR: [{ departmentId: null }, { departmentId: userDepartmentId(session) }] },
          include: { academicYearRef: true },
          orderBy: { startsAt: "asc" },
        }),
      ]);
      return {
        records: [
          ...events.map((event) =>
            record(
              event.id,
              event.title,
              `${event.location} · ${event.createdBy.name} · ${event.description}`,
              `${dateLabel(event.startsAt)}${event.endsAt ? ` – ${dateLabel(event.endsAt)}` : ""}`,
              event.status.replaceAll("_", " "),
              event.department?.name ?? "Vie du campus",
              {
                canEdit:
                  canManageCreatedContent(session, event) &&
                  (event.status === "PENDING" ||
                    (event.status === "PUBLISHED" &&
                      event.createdById === user.id &&
                      (user.role === Role.DEPARTMENT_HEAD || user.role === Role.DIRECTOR))),
                canDelete:
                  canManageCreatedContent(session, event) &&
                  (event.status === "PENDING"
                    ? event.createdById === user.id
                    : user.role === Role.DEPARTMENT_HEAD || user.role === Role.DIRECTOR),
                editValues: {
                  title: event.title,
                  details: event.description,
                  location: event.location,
                  startsAt: event.startsAt.toISOString(),
                },
              },
            ),
          ),
          ...calendarEntries.map((entry) =>
            record(
              entry.id,
              entry.title,
              entry.description ?? `Année universitaire ${entry.academicYearRef.label}`,
              `${dateLabel(entry.startsAt)}${entry.endsAt ? ` – ${dateLabel(entry.endsAt)}` : ""}`,
              "Au calendrier",
              entry.entryType,
            ),
          ),
        ],
      };
    }

    case "departements": {
      const departments = await prisma.department.findMany({
        where: departmentScope(session),
        include: {
          head: true,
          _count: { select: { members: true, courses: true } },
        },
        orderBy: { name: "asc" },
      });
      return {
        records: departments.map((department) =>
          record(
            department.id,
            department.name,
            `${department.head?.name ?? "Responsable à désigner"} · ${department._count.members} membre(s) · ${department._count.courses} cours`,
            department.code,
            "Actif",
            "Département",
          ),
        ),
      };
    }

    case "equipe": {
      const courseId = searchParams?.get("courseId") ?? "";
      if (courseId) {
        requireRoles(session, Role.DEPARTMENT_HEAD);
        await requireDepartmentCourse(courseId);
      } else {
        requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      }
      const staff = await prisma.user.findMany({
        where: {
          role: Role.PROFESSOR,
          ...(courseId
            ? { courseAssignments: { some: { courseId } } }
            : user.role === Role.DIRECTOR
              ? {}
              : { departmentId: userDepartmentId(session) }),
        },
        include: { department: true, _count: { select: { courseAssignments: true } } },
        orderBy: { name: "asc" },
      });
      return {
        records: staff.map((member) =>
          record(
            member.id,
            member.name,
            `${member.email} · ${member.department?.name ?? "Sans département"} · ${member._count.courseAssignments} cours affecté(s)`,
            member.staffNumber ?? "",
            "Enseignant",
            "Équipe pédagogique",
          ),
        ),
      };
    }

    case "etudiants": {
      const courseId = searchParams?.get("courseId");
      if (courseId) {
        if (user.role === Role.PROFESSOR) {
          await requireCourse(courseId);
        } else if (user.role === Role.DEPARTMENT_HEAD) {
          await requireDepartmentCourse(courseId);
        }
      }
      const studentWhere =
        user.role === Role.PROFESSOR
          ? {
              role: Role.STUDENT,
              enrollments: {
                some: courseId
                  ? { courseId }
                  : { course: { assignments: { some: { professorId: user.id } } } },
              },
            }
          : {
              role: Role.STUDENT,
              ...(user.role === Role.DIRECTOR
                ? {}
                : courseId
                  ? { enrollments: { some: { courseId } } }
                  : { departmentId: userDepartmentId(session) }),
            };
      const students = await prisma.user.findMany({
        where: studentWhere,
        include: {
          department: true,
          specialty: true,
          academicClass: true,
          studentGroup: true,
          _count: { select: { enrollments: true, attendanceRecords: true } },
        },
        orderBy: { name: "asc" },
      });
      return {
        records: students.map((student) => {
          const track = studentTrack(student);
          return record(
            student.id,
            `${student.name} · ${student.studentNumber ?? "Identifiant non renseigné"}`,
            `${track.program ?? student.department?.name ?? ""} · ${track.groupName ?? ""} · ${student._count.enrollments} cours · ${student._count.attendanceRecords} appel(s)`,
            track.yearLevel ? `Niveau ${track.yearLevel}` : "Parcours",
            "Inscrit",
            track.groupName ?? "Étudiant",
          );
        }),
      };
    }

    case "inscriptions": {
      const enrollments = await prisma.enrollment.findMany({
        where:
          user.role === Role.DIRECTOR
            ? {}
            : { course: { departmentId: userDepartmentId(session) } },
        include: {
          student: { include: { studentGroup: true } },
          course: { include: { specialty: true } },
          academicYearRef: true,
        },
        orderBy: [{ academicYearRef: { startsAt: "desc" } }, { student: { name: "asc" } }],
      });
      return {
        records: enrollments.map((enrollment) =>
          record(
            enrollment.id,
            `${enrollment.student.name} · ${enrollment.student.studentNumber ?? ""}`,
            `${enrollment.course.title} · ${enrollment.student.studentGroup?.code ?? "Groupe non attribué"}`,
            enrollment.academicYearRef.label,
            "Validée",
            enrollment.course.specialty?.name ?? "Cours",
          ),
        ),
      };
    }

    case "groupes": {
      const courseId = searchParams?.get("courseId");
      const academicClassId = searchParams?.get("academicClassId");
      let where: Prisma.StudentGroupWhereInput = user.role === Role.DIRECTOR
        ? {}
        : { academicClass: { specialty: { departmentId: userDepartmentId(session) } } };
      if (academicClassId && !courseId) {
        throw new ApiError(400, "Sélectionnez un cours pour charger les groupes compatibles.");
      }
      if (courseId) {
        requireRoles(session, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
        const course = await prisma.course.findFirst({
          where: { id: courseId, ...courseScope(session) },
          select: { departmentId: true, specialtyId: true, semesterId: true },
        });
        if (!course) throw new ApiError(404, "Cours introuvable dans votre périmètre.");
        where = {
          academicClass: {
            ...(academicClassId ? { id: academicClassId } : {}),
            specialty: {
              departmentId: course.departmentId,
              ...(course.specialtyId ? { id: course.specialtyId } : {}),
            },
            academicYear: { semesters: { some: { id: course.semesterId } } },
          },
        };
      }
      const groups = await prisma.studentGroup.findMany({
        where,
        include: { academicClass: { include: { specialty: true } } },
        orderBy: [{ academicClass: { code: "asc" } }, { code: "asc" }],
      });
      return {
        records: groups.map((group) =>
          record(
            group.id,
            academicClassId ? group.code : `${group.academicClass.code} · ${group.code}`,
            group.academicClass.specialty.name,
            group.academicClass.yearLevel.toString(),
            "Actif",
            "Groupe",
          ),
        ),
      };
    }

    // Listes de référence utilisées par les formulaires (listes déroulantes).
    case "semestres": {
      const semesters = await prisma.semester.findMany({
        include: { academicYear: true },
        orderBy: [{ academicYear: { startsAt: "desc" } }, { number: "asc" }],
      });
      return {
        records: semesters.map((semester) =>
          record(
            semester.id,
            `${semester.academicYear.label} · ${semester.name}`,
            semester.academicYear.isCurrent ? "Année en cours" : "",
            semester.number.toString(),
            "Disponible",
            "Semestre",
          ),
        ),
      };
    }

    case "annees": {
      const years = await prisma.academicYear.findMany({ orderBy: { startsAt: "desc" } });
      return {
        records: years.map((year) =>
          record(year.id, year.label, year.isCurrent ? "Année en cours" : "", "", "Disponible", "Année universitaire"),
        ),
      };
    }

    case "specialites": {
      const specialties = await prisma.specialty.findMany({
        where: user.role === Role.DIRECTOR ? {} : { departmentId: userDepartmentId(session) },
        include: { department: true },
        orderBy: [{ department: { name: "asc" } }, { name: "asc" }],
      });
      return {
        records: specialties.map((specialty) =>
          // `category` porte l'identifiant du département pour filtrer la liste dans les formulaires.
          record(specialty.id, specialty.name, `${specialty.department.name} · ${specialty.code}`, "", "Disponible", specialty.departmentId),
        ),
      };
    }

    case "batiments": {
      const buildings = await prisma.building.findMany({ orderBy: { name: "asc" } });
      return {
        records: buildings.map((building) =>
          record(building.id, building.name, building.campus, "", "Disponible", "Bâtiment"),
        ),
      };
    }

    case "salles": {
      requireRoles(session, Role.PROFESSOR, Role.DEPARTMENT_HEAD, Role.DIRECTOR);
      const rooms = await prisma.room.findMany({
        where: user.role === Role.DIRECTOR
          ? {}
          : {
              OR: [
                { buildingRef: { departmentId: null } },
                { buildingRef: { departmentId: userDepartmentId(session) } },
              ],
            },
        include: { buildingRef: true },
        orderBy: { code: "asc" },
      });
      return {
        records: rooms.map((room) =>
          record(
            room.id,
            room.code,
            room.buildingRef.name,
            `${room.capacity} places`,
            "Disponible",
            "Salle",
          ),
        ),
      };
    }

    case "gestion-academique": {
      const [courses, pendingRequests, upcomingExams] = await Promise.all([
        prisma.course.findMany({
          where: courseScope(session),
          include: {
            department: true,
            specialty: true,
            semesterRef: { include: { academicYear: true } },
            _count: { select: { enrollments: true } },
          },
          orderBy: { title: "asc" },
        }),
        prisma.onlineRequest.findMany({
          where: {
            ...(user.role === Role.DIRECTOR ? {} : { departmentId: userDepartmentId(session) }),
            status: { in: [RequestStatus.PENDING, RequestStatus.IN_REVIEW] },
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.exam.findMany({
          where: { course: courseScope(session), examDate: { gte: startOfTodayUtc() } },
          include: { course: true },
          orderBy: [{ examDate: "asc" }, { slot: "asc" }],
          take: 20,
        }),
      ]);
      return {
        records: [
          ...courses.map((course) =>
            record(course.id, course.title, `${course.department.name} · ${course._count.enrollments} inscription(s)`, course.semesterRef.academicYear.label, "Cours actif", course.specialty?.name ?? "Cours"),
          ),
          ...pendingRequests.map((request) =>
            record(request.id, request.title, request.details, dateLabel(request.createdAt), requestStatusLabel(request.status), "Demande"),
          ),
          ...upcomingExams.map((exam) =>
            record(exam.id, exam.title, exam.course.title, `${dayLabel(exam.examDate)} · ${slotLabel(exam.slot)}`, exam.status, "Examen"),
          ),
        ],
      };
    }

    case "indicateurs": {
      const departmentId = user.role === Role.DIRECTOR ? undefined : userDepartmentId(session);
      const [students, professors, courses, pendingRequests, publishedEvents] = await Promise.all([
        prisma.user.count({ where: { role: Role.STUDENT, ...(departmentId ? { departmentId } : {}) } }),
        prisma.user.count({ where: { role: Role.PROFESSOR, ...(departmentId ? { departmentId } : {}) } }),
        prisma.course.count({ where: departmentId ? { departmentId } : {} }),
        prisma.onlineRequest.count({
          where: {
            ...(departmentId ? { departmentId } : {}),
            status: { in: [RequestStatus.PENDING, RequestStatus.IN_REVIEW] },
          },
        }),
        prisma.universityEvent.count({ where: { status: "PUBLISHED" } }),
      ]);
      return {
        records: [
          record("students", "Étudiants inscrits", `${students} étudiant(s)`, "À ce jour", "Mesure actuelle", "Effectifs"),
          record("professors", "Enseignants", `${professors} enseignant(s)`, "À ce jour", "Mesure actuelle", "Effectifs"),
          record("courses", "Cours actifs", `${courses} cours`, "Année en cours", "Mesure actuelle", "Pédagogie"),
          record("requests", "Dossiers en attente", `${pendingRequests} demande(s)`, "À ce jour", "À traiter", "Administration"),
          record("events", "Événements publiés", `${publishedEvents} événement(s)`, "À ce jour", "Publié", "Vie étudiante"),
        ],
      };
    }

    case "services":
      return {
        records: serviceGroups.flatMap((group) =>
          group.links.map((link) =>
            record(link.slug, link.label, group.title, "Accès direct", "Disponible", group.title),
          ),
        ).map((item) => ({
          ...item,
          href: getServiceHref(item.id),
        })),
      };

    case "notifications": {
      const notifications = await prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      });
      return {
        records: notifications.map((notification) => ({
          ...record(
            notification.id,
            notification.title,
            notification.body,
            dateLabel(notification.createdAt),
            notification.readAt ? "Lu" : "Non lu",
            "Notification",
          ),
          href: notification.href ?? undefined,
        })),
      };
    }

    case "recipients": {
      const users = await prisma.user.findMany({
        where:
          user.role === Role.STUDENT
            ? {
                OR: [
                  { role: Role.DIRECTOR },
                  { role: Role.DEPARTMENT_HEAD, departmentId: userDepartmentId(session) },
                  {
                    role: Role.PROFESSOR,
                    courseAssignments: {
                      some: { course: { enrollments: { some: { studentId: user.id } } } },
                    },
                  },
                ],
              }
            : user.role === Role.PROFESSOR
              ? {
                  OR: [
                    { role: Role.DIRECTOR },
                    { role: Role.DEPARTMENT_HEAD, departmentId: userDepartmentId(session) },
                    {
                      role: Role.STUDENT,
                      enrollments: {
                        some: { course: { assignments: { some: { professorId: user.id } } } },
                      },
                    },
                  ],
                }
              : user.role === Role.DEPARTMENT_HEAD
                ? { OR: [{ role: Role.DIRECTOR }, { departmentId: userDepartmentId(session) }] }
                : { id: { not: user.id } },
        select: { id: true, name: true, email: true, role: true },
        orderBy: { name: "asc" },
      });
      return {
        records: users.map((recipient) =>
          record(
            recipient.id,
            recipient.name,
            `${recipient.email} · ${recipient.role}`,
            "",
            "Disponible",
            "Destinataire",
          ),
        ),
      };
    }

    default:
      throw new ApiError(404, "Service introuvable.");
  }
}
