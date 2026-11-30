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
import { getServiceHref, serviceGroups } from "@/lib/services";

export type PortalRecord = {
  id: string;
  title: string;
  detail: string;
  date: string;
  status: string;
  category: string;
  href?: string;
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

function timeLabel(date: Date) {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date);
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
): PortalRecord {
  return { id, title, detail, date, status, category };
}

function assertManagementPage(session: AuthenticatedSession, resource: string) {
  const departmentManagement = [
    "gestion-academique",
    "validations",
    "departements",
    "inscriptions",
    "indicateurs",
    "groupes",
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
          program: profile.program,
          yearLevel: profile.yearLevel,
          groupName: profile.groupName,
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
            ? [record(profile.id, "Identifiant étudiant", profile.studentNumber, profile.program ?? "", "Vérifié", "Scolarité")]
            : []),
          ...(profile.staffNumber
            ? [record(profile.id, "Identifiant professionnel", profile.staffNumber, profile.department?.name ?? "", "Vérifié", "Scolarité")]
            : []),
          record(profile.id, "Coordonnées", [profile.email, profile.phone].filter(Boolean).join(" · ") || "Aucune coordonnée secondaire", "Profil", profile.phone ? "À jour" : "À compléter", "Personnel"),
          ...(profile.address ? [record(profile.id, "Adresse", profile.address, "Profil", "À jour", "Personnel")] : []),
          ...(profile.specialty ? [record(profile.id, "Spécialité", profile.specialty.name, profile.department?.name ?? "", "Affectée", "Scolarité")] : []),
          ...(profile.academicClass
            ? [record(profile.id, "Classe et groupe", `${profile.academicClass.code} · ${profile.studentGroup?.code ?? profile.groupName ?? "Groupe à confirmer"}`, profile.academicClass.academicYear.label, "Inscrit", "Scolarité")]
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
          assignments: { include: { professor: true } },
          _count: { select: { enrollments: true, materials: true } },
        },
        orderBy: [{ semester: "asc" }, { title: "asc" }],
      });
      return {
        records: courses.map((course) =>
          record(
            course.id,
            course.title,
            `${course.code} · ${course.assignments.map((item) => item.professor.name).join(", ") || course.department.name} · ${course.specialty?.name ?? course.program} · ${course.credits} crédits · Coef. ${course.coefficient.toString()} · ${course._count.enrollments} étudiant(s) · ${course._count.materials} ressource(s)`,
            `Semestre ${course.semester} · ${course.academicYear}`,
            "Actif",
            course.program,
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
                  { groupName: null },
                  { groupName: user.groupName ?? "" },
                ],
              }
            : {}),
        },
        include: {
          course: { include: { assignments: { include: { professor: true } } } },
          room: { include: { buildingRef: true } },
        },
        orderBy: [{ weekday: "asc" }, { startsAt: "asc" }],
      });
      return {
        records: entries.map((entry) =>
          record(
            entry.id,
            entry.course.title,
            `${entry.sessionType} · ${entry.course.assignments.map((item) => item.professor.name).join(", ") || "Enseignant à confirmer"} · ${entry.room?.code ?? "Salle à confirmer"}${entry.room?.buildingRef ? ` · ${entry.room.buildingRef.name}` : ""} · ${entry.groupName ?? ""}`,
            `${dayLabels[entry.weekday] ?? "Jour à confirmer"} · ${timeLabel(entry.startsAt)}–${timeLabel(entry.endsAt)}`,
            "Confirmé",
            entry.sessionType,
          ),
        ),
      };
    }

    case "examens": {
      const exams = await prisma.exam.findMany({
        where: { course: courseScope(session) },
        include: {
          course: true,
          room: true,
          proctors: { include: { professor: { select: { name: true } } } },
        },
        orderBy: { startsAt: "asc" },
      });
      return {
        records: exams.map((exam) =>
          record(
            exam.id,
            exam.title,
            `${exam.course.title} · ${exam.course.program} · ${exam.room?.code ?? "Salle à confirmer"}${exam.proctors.length ? ` · Surveillant(s) : ${exam.proctors.map(({ professor }) => professor.name).join(", ")}` : ""}`,
            `${dateLabel(exam.startsAt)} · ${timeLabel(exam.startsAt)} · ${exam.durationMin} min`,
            exam.status === "PUBLISHED" ? "Publié" : exam.status,
            exam.type,
          ),
        ),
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
              include: { student: true },
              orderBy: [{ academicYear: "desc" }, { semester: "asc" }],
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
              `Délibération · Semestre ${deliberation.semester} · ${deliberation.academicYear}`,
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
            include: { offer: true, student: true },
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
                `${application.offer.title} · ${application.offer.company}`,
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
        orderBy: { createdAt: "desc" },
      });
      return {
        records: offers.map((offer) =>
          record(
            offer.id,
            `${offer.title} · ${offer.company}`,
            `${offer.location} · ${offer.description}`,
            dateLabel(offer.createdAt),
            offer.published ? "Publié" : "Brouillon",
            offer.offerType,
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
          ...(user.program ? { program: user.program } : {}),
        },
        include: { courses: { include: { course: true }, orderBy: { semester: "asc" } } },
        orderBy: [{ academicYear: "desc" }, { title: "asc" }],
      });
      return {
        records: plans.flatMap((plan) =>
          plan.courses.map((entry) =>
            record(
              entry.id,
              `${plan.title} · ${entry.course.title}`,
              `${entry.course.code} · ${entry.course.credits} crédits · ${entry.required ? "Obligatoire" : "Optionnel"}`,
              plan.academicYear,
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
            ),
          ),
          ...calendarEntries.map((entry) =>
            record(
              entry.id,
              entry.title,
              entry.description ?? `Année universitaire ${entry.academicYear}`,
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
          _count: { select: { enrollments: true, attendanceRecords: true } },
        },
        orderBy: { name: "asc" },
      });
      return {
        records: students.map((student) =>
          record(
            student.id,
            `${student.name} · ${student.studentNumber ?? "Identifiant non renseigné"}`,
            `${student.program ?? student.department?.name ?? ""} · ${student.groupName ?? ""} · ${student._count.enrollments} cours · ${student._count.attendanceRecords} appel(s)`,
            student.yearLevel ? `Niveau ${student.yearLevel}` : "Parcours",
            "Inscrit",
            student.groupName ?? "Étudiant",
          ),
        ),
      };
    }

    case "inscriptions": {
      const enrollments = await prisma.enrollment.findMany({
        where:
          user.role === Role.DIRECTOR
            ? {}
            : { course: { departmentId: userDepartmentId(session) } },
        include: { student: true, course: true },
        orderBy: [{ academicYear: "desc" }, { student: { name: "asc" } }],
      });
      return {
        records: enrollments.map((enrollment) =>
          record(
            enrollment.id,
            `${enrollment.student.name} · ${enrollment.student.studentNumber ?? ""}`,
            `${enrollment.course.title} · ${enrollment.groupName ?? "Groupe non attribué"}`,
            enrollment.academicYear,
            "Validée",
            enrollment.course.program,
          ),
        ),
      };
    }

    case "groupes": {
      const groups = await prisma.studentGroup.findMany({
        where: user.role === Role.DIRECTOR
          ? {}
          : { academicClass: { specialty: { departmentId: userDepartmentId(session) } } },
        include: { academicClass: { include: { specialty: true } } },
        orderBy: [{ academicClass: { code: "asc" } }, { code: "asc" }],
      });
      return {
        records: groups.map((group) =>
          record(
            group.id,
            group.code,
            `${group.academicClass.specialty.name} · ${group.academicClass.code}`,
            group.academicClass.yearLevel.toString(),
            "Actif",
            "Groupe",
          ),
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
                { buildingId: null },
                { buildingRef: { is: { departmentId: userDepartmentId(session) } } },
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
            room.buildingRef?.name ?? room.building,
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
          include: { department: true, _count: { select: { enrollments: true } } },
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
          where: { course: courseScope(session), startsAt: { gte: new Date() } },
          include: { course: true },
          orderBy: { startsAt: "asc" },
          take: 20,
        }),
      ]);
      return {
        records: [
          ...courses.map((course) =>
            record(course.id, course.title, `${course.department.name} · ${course._count.enrollments} inscription(s)`, course.academicYear, "Cours actif", course.program),
          ),
          ...pendingRequests.map((request) =>
            record(request.id, request.title, request.details, dateLabel(request.createdAt), requestStatusLabel(request.status), "Demande"),
          ),
          ...upcomingExams.map((exam) =>
            record(exam.id, exam.title, exam.course.title, dateLabel(exam.startsAt), exam.status, "Examen"),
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
