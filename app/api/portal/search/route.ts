import { RequestStatus, Role, type Prisma } from "@prisma/client";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { apiErrorResponse, jsonNotAuthenticated } from "@/lib/api-response";
import { getCurrentSession } from "@/lib/auth";
import {
  courseScope,
  documentScope,
  requestScope,
  userDepartmentId,
} from "@/lib/authorization";
import { prisma } from "@/lib/db";

type SearchRecord = { label: string; href: string; group: string };

export async function GET(request: Request) {
  try {
    const session = await getCurrentSession();
    if (!session) return jsonNotAuthenticated();

    const term = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    if (term.length < 2) return NextResponse.json({ records: [] });
    if (term.length > 100) {
      return NextResponse.json({ error: "La recherche ne peut pas dépasser 100 caractères." }, { status: 400 });
    }

    const text = { contains: term, mode: "insensitive" as const };
    const role = session.user.role;
    const departmentId = userDepartmentId(session);
    const departmentManagement = role === Role.DEPARTMENT_HEAD || role === Role.DIRECTOR;
    const segments: Record<Role, string> = {
      [Role.STUDENT]: "",
      [Role.PROFESSOR]: "/professeur",
      [Role.DEPARTMENT_HEAD]: "/chef-departement",
      [Role.DIRECTOR]: "/directeur",
    };
    const href = (resource: string) => `${segments[role]}/${resource}` || "/";

    const announcementScope: Prisma.AnnouncementWhereInput = {
      AND: [
        departmentManagement ? {} : { publishedAt: { not: null } },
        role === Role.DIRECTOR
          ? {}
          : { OR: [{ departmentId: null }, { departmentId }] },
        { OR: [{ targetRole: null }, { targetRole: role }] },
        { OR: [{ title: text }, { body: text }] },
      ],
    };
    const offerScope: Prisma.InternshipOfferWhereInput =
      role === Role.STUDENT
        ? { published: true, OR: [{ deadline: null }, { deadline: { gte: new Date() } }] }
        : role === Role.DIRECTOR
          ? {}
          : { departmentId };
    const eventScope: Prisma.UniversityEventWhereInput =
      role === Role.DIRECTOR
        ? {}
        : role === Role.DEPARTMENT_HEAD
          ? { OR: [{ status: "PUBLISHED" }, { departmentId }] }
          : { status: "PUBLISHED" };

    const [
      courses,
      exams,
      materials,
      documents,
      announcements,
      offers,
      requests,
      events,
      libraryItems,
    ] = await Promise.all([
      prisma.course.findMany({
        where: {
          ...courseScope(session),
          OR: [{ title: text }, { code: text }],
        },
        select: { title: true },
        take: 5,
      }),
      prisma.exam.findMany({
        where: {
          course: {
            ...courseScope(session),
            OR: [{ title: text }, { code: text }],
          },
          OR: [{ title: text }, { type: text }],
        },
        include: { course: { select: { title: true } } },
        take: 5,
      }),
      prisma.learningMaterial.findMany({
        where: {
          course: courseScope(session),
          OR: [{ title: text }, { description: text }],
        },
        select: { title: true },
        take: 5,
      }),
      prisma.document.findMany({
        where: {
          ...documentScope(session),
          OR: [{ title: text }, { category: text }],
        },
        select: { title: true },
        take: 5,
      }),
      prisma.announcement.findMany({
        where: announcementScope,
        select: { title: true },
        take: 5,
      }),
      prisma.internshipOffer.findMany({
        where: {
          AND: [offerScope, { OR: [{ title: text }, { companyRef: { name: text } }, { description: text }] }],
        },
        select: { title: true },
        take: 5,
      }),
      prisma.onlineRequest.findMany({
        where: {
          ...requestScope(session),
          ...(role === Role.DIRECTOR || role === Role.DEPARTMENT_HEAD
            ? { status: { in: [RequestStatus.PENDING, RequestStatus.IN_REVIEW, RequestStatus.NEEDS_INFO] } }
            : {}),
          OR: [{ title: text }, { details: text }],
        },
        select: { title: true },
        take: 5,
      }),
      prisma.universityEvent.findMany({
        where: {
          AND: [eventScope, { OR: [{ title: text }, { description: text }, { location: text }] }],
        },
        select: { title: true },
        take: 5,
      }),
      prisma.libraryItem.findMany({
        where: { OR: [{ title: text }, { author: text }, { callNumber: text }] },
        select: { title: true },
        take: 5,
      }),
    ]);

    const records: SearchRecord[] = [
      ...courses.map(({ title }) => ({ label: title, href: href("cours"), group: "Cours" })),
      ...exams.map(({ title, course }) => ({ label: title, href: href("examens"), group: course.title })),
      ...materials.map(({ title }) => ({ label: title, href: href("documents"), group: "Supports de cours" })),
      ...documents.map(({ title }) => ({ label: title, href: href("documents"), group: "Documents" })),
      ...announcements.map(({ title }) => ({ label: title, href: href("annonces"), group: "Annonces" })),
      ...offers.map(({ title }) => ({ label: title, href: href("offres"), group: "Stages et emploi" })),
      ...requests.map(({ title }) => ({ label: title, href: href("demandes"), group: "Demandes" })),
      ...events.map(({ title }) => ({ label: title, href: href("evenements"), group: "Événements" })),
      ...libraryItems.map(({ title }) => ({ label: title, href: href("bibliotheque"), group: "Bibliothèque" })),
    ];

    return NextResponse.json({ records: records.slice(0, 12) });
  } catch (error) {
    unstable_rethrow(error);
    return apiErrorResponse(error);
  }
}
