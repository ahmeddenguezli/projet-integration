import { RequestStatus, Role } from "@prisma/client";
import { NextResponse } from "next/server";
import { apiErrorResponse, jsonNotAuthenticated } from "@/lib/api-response";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadPortalData } from "@/lib/portal-data";

export async function GET(request: Request) {
  if (!request.headers.get("cookie")) return jsonNotAuthenticated();
  try {
    const session = await getCurrentSession();
    if (!session) return jsonNotAuthenticated();
    const role = session.user.role;
    const [courses, timetable, grades, absences, requests, offers, documents, announcements, events] =
      await Promise.all([
        loadPortalData("cours", session),
        loadPortalData("emploi-du-temps", session),
        loadPortalData("notes", session),
        loadPortalData("absences", session),
        loadPortalData("demandes", session),
        loadPortalData("offres", session),
        loadPortalData("documents", session),
        loadPortalData("annonces", session),
        loadPortalData("evenements", session),
      ]);

    const [courseCount, pendingRequests, conversationCount, gradeValues] = await Promise.all([
      prisma.course.count({
        where:
          role === Role.STUDENT
            ? { enrollments: { some: { studentId: session.user.id } } }
            : role === Role.PROFESSOR
              ? { assignments: { some: { professorId: session.user.id } } }
              : role === Role.DEPARTMENT_HEAD
                ? { departmentId: session.user.departmentId ?? "00000000-0000-0000-0000-000000000000" }
                : {},
      }),
      prisma.onlineRequest.count({
        where:
          role === Role.STUDENT || role === Role.PROFESSOR
            ? { ownerId: session.user.id, status: { in: [RequestStatus.PENDING, RequestStatus.IN_REVIEW] } }
            : role === Role.DEPARTMENT_HEAD
              ? { departmentId: session.user.departmentId ?? "00000000-0000-0000-0000-000000000000", status: { in: [RequestStatus.PENDING, RequestStatus.IN_REVIEW] } }
              : { status: { in: [RequestStatus.PENDING, RequestStatus.IN_REVIEW] } },
      }),
      prisma.conversationParticipant.count({ where: { userId: session.user.id } }),
      role === Role.STUDENT
        ? prisma.grade.findMany({
            where: { studentId: session.user.id, published: true },
            select: { value: true, maxValue: true },
          })
        : Promise.resolve([]),
    ]);

    const mean = gradeValues.length
      ? gradeValues.reduce((total, grade) => total + (Number(grade.value) / Number(grade.maxValue)) * 20, 0) /
        gradeValues.length
      : null;
    const stats =
      role === Role.STUDENT
        ? [
            { label: "Moyenne générale", value: mean === null ? "—" : `${mean.toFixed(1).replace(".", ",")} / 20`, note: `${gradeValues.length} résultat(s) publié(s)`, tone: "success" },
            { label: "Cours ce semestre", value: String(courseCount), note: "Inscription active", tone: "muted" },
            { label: "Absences", value: String(absences.records.length), note: "Suivi de présence", tone: absences.records.length ? "warning" : "success" },
            { label: "Demandes", value: String(requests.records.length), note: `${pendingRequests} en attente`, tone: pendingRequests ? "warning" : "success" },
          ]
        : [
            { label: "Cours suivis", value: String(courseCount), note: "Affectations actives", tone: "muted" },
            { label: "Dossiers en attente", value: String(pendingRequests), note: "Demandes à traiter", tone: pendingRequests ? "warning" : "success" },
            { label: "Conversations", value: String(conversationCount), note: "Messagerie de l’espace", tone: "muted" },
            { label: "Annonces publiées", value: String(announcements.records.length), note: "Visibles dans votre périmètre", tone: "success" },
          ];

    const nextSession = timetable.records[0];
    const priorities = [
      ...(nextSession
        ? [{ title: nextSession.title, detail: `${nextSession.date} · ${nextSession.detail}`, href: "/emploi-du-temps" }]
        : []),
      ...(pendingRequests
        ? [{
            title: `${pendingRequests} dossier(s) à traiter`,
            detail: "Consultez les demandes qui relèvent de votre périmètre.",
            href: role === Role.DIRECTOR
              ? "/directeur/validations"
              : role === Role.DEPARTMENT_HEAD
                ? "/chef-departement/validations"
                : role === Role.STUDENT
                  ? "/demandes"
                  : "/professeur/documents",
          }]
        : []),
      ...(announcements.records[0]
        ? [{ title: announcements.records[0].title, detail: announcements.records[0].detail, href: "/annonces" }]
        : []),
    ];

    return NextResponse.json({
      user: {
        name: session.user.name,
        role,
        program: session.user.program,
        yearLevel: session.user.yearLevel,
        groupName: session.user.groupName,
        department: session.user.department?.name ?? null,
      },
      stats,
      priorities,
      timetable: timetable.records,
      grades: grades.records,
      absences: absences.records,
      courses: courses.records,
      requests: requests.records,
      offers: offers.records,
      documents: documents.records,
      announcements: announcements.records,
      events: events.records,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
