import {
  ApplicationStatus,
  AttendanceStatus,
  PrismaClient,
  RequestStatus,
  Role,
} from "@prisma/client";
import { hashPassword } from "../lib/password";

const prisma = new PrismaClient();
const password = process.env.DEMO_PASSWORD ?? "ahmed123";
const currentDate = new Date();
const academicYearStart =
  currentDate.getUTCMonth() >= 8
    ? currentDate.getUTCFullYear()
    : currentDate.getUTCFullYear() - 1;
const academicYear = `${academicYearStart}-${academicYearStart + 1}`;

function dateAtOffset(days: number, hour = 9, minute = 0) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours(hour, minute, 0, 0);
  return date;
}

function atTime(value: string) {
  return new Date(`1970-01-01T${value}:00.000Z`);
}

function academicDate(year: number, month: number, day: number, hour = 0) {
  return new Date(Date.UTC(year, month - 1, day, hour));
}

async function main() {
  const passwordHash = await hashPassword(password);
  const department = await prisma.department.upsert({
    where: { code: "TI" },
    update: { name: "Technologies de l’informatique" },
    create: {
      code: "TI",
      name: "Technologies de l’informatique",
      description: "Département des technologies de l’information et du numérique.",
    },
  });

  const previousAcademicYearLabel = `${academicYearStart - 1}-${academicYearStart}`;
  const academicYearRecord = await prisma.academicYear.upsert({
    where: { label: academicYear },
    update: {
      startsAt: academicDate(academicYearStart, 9, 1),
      endsAt: academicDate(academicYearStart + 1, 8, 31, 23),
      isCurrent: true,
    },
    create: {
      label: academicYear,
      startsAt: academicDate(academicYearStart, 9, 1),
      endsAt: academicDate(academicYearStart + 1, 8, 31, 23),
      isCurrent: true,
    },
  });
  const previousAcademicYear = await prisma.academicYear.upsert({
    where: { label: previousAcademicYearLabel },
    update: {
      startsAt: academicDate(academicYearStart - 1, 9, 1),
      endsAt: academicDate(academicYearStart, 8, 31, 23),
      isCurrent: false,
    },
    create: {
      label: previousAcademicYearLabel,
      startsAt: academicDate(academicYearStart - 1, 9, 1),
      endsAt: academicDate(academicYearStart, 8, 31, 23),
      isCurrent: false,
    },
  });

  const semesterSeeds = [
    { year: previousAcademicYear, number: 1, name: "Semestre 1", startsAt: academicDate(academicYearStart - 1, 9, 1), endsAt: academicDate(academicYearStart, 1, 31, 23) },
    { year: previousAcademicYear, number: 2, name: "Semestre 2", startsAt: academicDate(academicYearStart, 2, 1), endsAt: academicDate(academicYearStart, 8, 31, 23) },
    { year: academicYearRecord, number: 3, name: "Semestre 3", startsAt: academicDate(academicYearStart, 9, 1), endsAt: academicDate(academicYearStart + 1, 1, 31, 23) },
    { year: academicYearRecord, number: 4, name: "Semestre 4", startsAt: academicDate(academicYearStart + 1, 2, 1), endsAt: academicDate(academicYearStart + 1, 8, 31, 23) },
  ];
  const semesters = await Promise.all(
    semesterSeeds.map(({ year, number, name, startsAt, endsAt }) =>
      prisma.semester.upsert({
        where: { academicYearId_number: { academicYearId: year.id, number } },
        update: { name, startsAt, endsAt },
        create: { academicYearId: year.id, number, name, startsAt, endsAt },
      }),
    ),
  );
  const currentSemester = semesters.find((semester) => semester.number === 3);
  if (!currentSemester) throw new Error("Le semestre 3 courant n’a pas été créé.");

  const [developmentSpecialty, networkSpecialty] = await Promise.all([
    prisma.specialty.upsert({
      where: { departmentId_code: { departmentId: department.id, code: "DSI" } },
      update: { name: "Développement des systèmes d’information" },
      create: {
        departmentId: department.id,
        code: "DSI",
        name: "Développement des systèmes d’information",
      },
    }),
    prisma.specialty.upsert({
      where: { departmentId_code: { departmentId: department.id, code: "RS" } },
      update: { name: "Réseaux et systèmes" },
      create: {
        departmentId: department.id,
        code: "RS",
        name: "Réseaux et systèmes",
      },
    }),
  ]);
  const [developmentClass, networkClass] = await Promise.all([
    prisma.academicClass.upsert({
      where: {
        specialtyId_academicYearId_code: {
          specialtyId: developmentSpecialty.id,
          academicYearId: academicYearRecord.id,
          code: "TI2",
        },
      },
      update: { yearLevel: 2 },
      create: {
        specialtyId: developmentSpecialty.id,
        academicYearId: academicYearRecord.id,
        code: "TI2",
        yearLevel: 2,
      },
    }),
    prisma.academicClass.upsert({
      where: {
        specialtyId_academicYearId_code: {
          specialtyId: networkSpecialty.id,
          academicYearId: academicYearRecord.id,
          code: "TI2",
        },
      },
      update: { yearLevel: 2 },
      create: {
        specialtyId: networkSpecialty.id,
        academicYearId: academicYearRecord.id,
        code: "TI2",
        yearLevel: 2,
      },
    }),
  ]);
  const [groupA, groupB] = await Promise.all([
    prisma.studentGroup.upsert({
      where: { academicClassId_code: { academicClassId: developmentClass.id, code: "TI2 A" } },
      update: {},
      create: { academicClassId: developmentClass.id, code: "TI2 A" },
    }),
    prisma.studentGroup.upsert({
      where: { academicClassId_code: { academicClassId: networkClass.id, code: "TI2 B" } },
      update: {},
      create: { academicClassId: networkClass.id, code: "TI2 B" },
    }),
  ]);

  const createUser = (data: {
    email: string;
    name: string;
    role: Role;
    studentNumber?: string;
    staffNumber?: string;
    program?: string;
    yearLevel?: number;
    groupName?: string;
    departmentId?: string;
    academicClassId?: string;
    groupId?: string;
    specialtyId?: string;
  }) =>
    prisma.user.upsert({
      where: { email: data.email },
      update: {
        name: data.name,
        role: data.role,
        studentNumber: data.studentNumber,
        staffNumber: data.staffNumber,
        program: data.program,
        yearLevel: data.yearLevel,
        groupName: data.groupName,
        departmentId: data.departmentId,
        academicClassId: data.academicClassId,
        groupId: data.groupId,
        specialtyId: data.specialtyId,
        passwordHash,
      },
      create: { ...data, passwordHash },
    });

  const [student, secondStudent, thirdStudent, professor, secondProfessor, departmentHead, director] = await Promise.all([
    createUser({
      email: "student1@isetspace.test",
      name: "Mariem Khelifi",
      role: Role.STUDENT,
      studentNumber: "2026-TI-0101",
      program: "Technologies de l’informatique",
      yearLevel: 2,
      groupName: "TI2 A",
      departmentId: department.id,
      academicClassId: developmentClass.id,
      groupId: groupA.id,
      specialtyId: developmentSpecialty.id,
    }),
    createUser({
      email: "student2@isetspace.test",
      name: "Yassine Ben Salem",
      role: Role.STUDENT,
      studentNumber: "2026-TI-0102",
      program: "Technologies de l’informatique",
      yearLevel: 2,
      groupName: "TI2 A",
      departmentId: department.id,
      academicClassId: developmentClass.id,
      groupId: groupA.id,
      specialtyId: developmentSpecialty.id,
    }),
    createUser({
      email: "student3@isetspace.test",
      name: "Inès Gharbi",
      role: Role.STUDENT,
      studentNumber: "2026-TI-0103",
      program: "Technologies de l’informatique",
      yearLevel: 2,
      groupName: "TI2 B",
      departmentId: department.id,
      academicClassId: networkClass.id,
      groupId: groupB.id,
      specialtyId: networkSpecialty.id,
    }),
    createUser({
      email: "professor1@isetspace.test",
      name: "Leïla Mansour",
      role: Role.PROFESSOR,
      staffNumber: "ENS-TI-031",
      departmentId: department.id,
    }),
    createUser({
      email: "professor2@isetspace.test",
      name: "Hatem Jaziri",
      role: Role.PROFESSOR,
      staffNumber: "ENS-TI-032",
      departmentId: department.id,
    }),
    createUser({
      email: "chef@isetspace.test",
      name: "Sami Trabelsi",
      role: Role.DEPARTMENT_HEAD,
      staffNumber: "CAD-TI-010",
      departmentId: department.id,
    }),
    createUser({
      email: "directeur@isetspace.test",
      name: "Nadia Kammoun",
      role: Role.DIRECTOR,
      staffNumber: "DIR-010",
    }),
  ]);

  await prisma.department.update({
    where: { id: department.id },
    data: { headId: departmentHead.id },
  });

  const courses = await Promise.all(
    [
      {
        code: "TI2-BD",
        title: "Bases de données",
        credits: 4,
        coefficient: 2,
        semester: 3,
      },
      {
        code: "TI2-WEB",
        title: "Développement web",
        credits: 5,
        coefficient: 2,
        semester: 3,
      },
      {
        code: "TI2-JAVA",
        title: "Programmation Java",
        credits: 4,
        coefficient: 2,
        semester: 3,
      },
      {
        code: "TI2-RES",
        title: "Réseaux informatiques",
        credits: 4,
        coefficient: 2,
        semester: 3,
      },
      {
        code: "TI2-ALGO",
        title: "Algorithmique avancée",
        credits: 3,
        coefficient: 1.5,
        semester: 3,
      },
      {
        code: "TI2-ANG",
        title: "Anglais technique",
        credits: 2,
        coefficient: 1,
        semester: 3,
      },
    ].map((course) => {
      const specialtyId = course.code === "TI2-RES" ? networkSpecialty.id : developmentSpecialty.id;
      const academicRelations = {
        departmentId: department.id,
        academicYear,
        academicYearId: academicYearRecord.id,
        semesterId: currentSemester.id,
        specialtyId,
        program: "Technologies de l’informatique",
      };
      return prisma.course.upsert({
        where: { code: course.code },
        update: { ...course, ...academicRelations },
        create: {
          ...course,
          ...academicRelations,
          description: `Enseignement de ${course.title.toLocaleLowerCase("fr")}.`,
        },
      });
    }),
  );

  await Promise.all(
    courses.map(async (course, index) => {
      const assignedProfessor = index % 2 === 0 ? professor : secondProfessor;
      await prisma.courseAssignment.upsert({
        where: {
          courseId_professorId: {
            courseId: course.id,
            professorId: assignedProfessor.id,
          },
        },
        update: {},
        create: { courseId: course.id, professorId: assignedProfessor.id },
      });

      for (const enrolledStudent of [student, secondStudent, thirdStudent]) {
        await prisma.enrollment.upsert({
          where: {
            studentId_courseId_academicYear: {
              studentId: enrolledStudent.id,
              courseId: course.id,
              academicYear,
            },
          },
          update: { groupName: enrolledStudent.groupName, academicYearId: academicYearRecord.id },
          create: {
            studentId: enrolledStudent.id,
            courseId: course.id,
            academicYear,
            academicYearId: academicYearRecord.id,
            groupName: enrolledStudent.groupName,
          },
        });
      }
    }),
  );

  const [mainBuilding, laboratoryBuilding] = await Promise.all([
    prisma.building.upsert({
      where: { code: "BAT-B" },
      update: {
        name: "Bâtiment B",
        campus: "Campus universitaire de Radès",
        departmentId: department.id,
      },
      create: {
        code: "BAT-B",
        name: "Bâtiment B",
        campus: "Campus universitaire de Radès",
        departmentId: department.id,
      },
    }),
    prisma.building.upsert({
      where: { code: "BAT-LAB" },
      update: {
        name: "Bâtiment des laboratoires",
        campus: "Campus universitaire de Radès",
        departmentId: department.id,
      },
      create: {
        code: "BAT-LAB",
        name: "Bâtiment des laboratoires",
        campus: "Campus universitaire de Radès",
        departmentId: department.id,
      },
    }),
  ]);
  const [room, secondRoom, lab] = await Promise.all([
    prisma.room.upsert({
      where: { code: "B204" },
      update: { building: "Bâtiment B", buildingId: mainBuilding.id, capacity: 40 },
      create: { code: "B204", building: "Bâtiment B", buildingId: mainBuilding.id, capacity: 40 },
    }),
    prisma.room.upsert({
      where: { code: "B206" },
      update: { building: "Bâtiment B", buildingId: mainBuilding.id, capacity: 32 },
      create: { code: "B206", building: "Bâtiment B", buildingId: mainBuilding.id, capacity: 32 },
    }),
    prisma.room.upsert({
      where: { code: "LAB3" },
      update: {
        building: "Bâtiment des laboratoires",
        buildingId: laboratoryBuilding.id,
        capacity: 24,
      },
      create: {
        code: "LAB3",
        building: "Bâtiment des laboratoires",
        buildingId: laboratoryBuilding.id,
        capacity: 24,
      },
    }),
  ]);

  const schedulePlan = [
    { course: courses[0], weekday: 1, start: "08:30", end: "10:00", group: "TI2 A", room, type: "COURS MAGISTRAL" },
    { course: courses[0], weekday: 1, start: "10:15", end: "11:45", group: "TI2 B", room, type: "COURS MAGISTRAL" },
    { course: courses[3], weekday: 1, start: "13:30", end: "15:30", group: "TI2 A", room: lab, type: "TRAVAUX PRATIQUES" },
    { course: courses[3], weekday: 1, start: "15:45", end: "17:45", group: "TI2 B", room: lab, type: "TRAVAUX PRATIQUES" },
    { course: courses[1], weekday: 2, start: "10:15", end: "11:45", group: "TI2 A", room, type: "COURS MAGISTRAL" },
    { course: courses[1], weekday: 2, start: "13:30", end: "15:00", group: "TI2 B", room, type: "COURS MAGISTRAL" },
    { course: courses[4], weekday: 3, start: "08:30", end: "10:30", group: "TI2 A", room: lab, type: "TRAVAUX PRATIQUES" },
    { course: courses[4], weekday: 3, start: "10:45", end: "12:45", group: "TI2 B", room: lab, type: "TRAVAUX PRATIQUES" },
    { course: courses[5], weekday: 3, start: "14:00", end: "15:30", group: "TI2 A", room: secondRoom, type: "COURS MAGISTRAL" },
    { course: courses[5], weekday: 3, start: "15:45", end: "17:15", group: "TI2 B", room: secondRoom, type: "COURS MAGISTRAL" },
    { course: courses[2], weekday: 4, start: "08:30", end: "10:00", group: "TI2 A", room, type: "COURS MAGISTRAL" },
    { course: courses[2], weekday: 4, start: "10:15", end: "11:45", group: "TI2 B", room, type: "COURS MAGISTRAL" },
    { course: courses[0], weekday: 4, start: "13:30", end: "15:30", group: "TI2 A", room: lab, type: "TRAVAUX PRATIQUES" },
    { course: courses[0], weekday: 4, start: "15:45", end: "17:45", group: "TI2 B", room: lab, type: "TRAVAUX PRATIQUES" },
  ];

  const scheduleEntries = await Promise.all(
    schedulePlan.map(({ course, weekday, start, end, group, room: scheduledRoom, type }) => {
      const startsAt = atTime(start);
      const endsAt = atTime(end);
      const studentGroup = group === "TI2 A" ? groupA : groupB;
      return prisma.scheduleEntry.upsert({
        where: {
          courseId_weekday_startsAt_groupName: {
            courseId: course.id,
            weekday,
            startsAt,
            groupName: group,
          },
        },
        update: {
          departmentId: department.id,
          roomId: scheduledRoom.id,
          groupId: studentGroup.id,
          endsAt,
          sessionType: type,
        },
        create: {
          courseId: course.id,
          departmentId: department.id,
          roomId: scheduledRoom.id,
          groupId: studentGroup.id,
          weekday,
          startsAt,
          endsAt,
          groupName: group,
          sessionType: type,
        },
      });
    }),
  );

  const studyPlan = await prisma.studyPlan.upsert({
    where: {
      program_academicYear_departmentId: {
        program: "Technologies de l’informatique",
        academicYear,
        departmentId: department.id,
      },
    },
    update: {
      title: `Plan d’études TI · ${academicYear.replace("-", "–")}`,
      academicYearId: academicYearRecord.id,
    },
    create: {
      title: `Plan d’études TI · ${academicYear.replace("-", "–")}`,
      program: "Technologies de l’informatique",
      academicYear,
      academicYearId: academicYearRecord.id,
      departmentId: department.id,
    },
  });
  await Promise.all(
    courses.map((course) =>
      prisma.studyPlanCourse.upsert({
        where: { studyPlanId_courseId: { studyPlanId: studyPlan.id, courseId: course.id } },
        update: { semester: course.semester },
        create: { studyPlanId: studyPlan.id, courseId: course.id, semester: course.semester },
      }),
    ),
  );

  async function saveExam(
    courseId: string,
    title: string,
    type: string,
    startsAt: Date,
    durationMin: number,
    roomId: string,
  ) {
    const existing = await prisma.exam.findFirst({ where: { courseId, title } });
    const data = { type, startsAt, durationMin, roomId, status: "PUBLISHED" };
    return existing
      ? prisma.exam.update({ where: { id: existing.id }, data })
      : prisma.exam.create({ data: { courseId, title, ...data } });
  }

  const [databaseExam, webExam, networkExam] = await Promise.all([
    saveExam(
      courses[0].id,
      "Contrôle continu · Bases de données",
      "CONTRÔLE CONTINU",
      dateAtOffset(7, 8, 15),
      90,
      room.id,
    ),
    saveExam(
      courses[1].id,
      "Évaluation pratique · Développement web",
      "TRAVAUX PRATIQUES",
      dateAtOffset(10, 10, 0),
      120,
      lab.id,
    ),
    saveExam(
      courses[3].id,
      "Examen · Réseaux informatiques",
      "EXAMEN",
      dateAtOffset(14, 13, 30),
      120,
      secondRoom.id,
    ),
  ]);
  const students = [student, secondStudent, thirdStudent];
  const gradeValues = [
    { exam: databaseExam, course: courses[0], enteredBy: professor, values: [16.5, 8.5, 13.25], coefficient: 2 },
    { exam: webExam, course: courses[1], enteredBy: secondProfessor, values: [15, 11.5, 17.5], coefficient: 1 },
    { exam: networkExam, course: courses[3], enteredBy: secondProfessor, values: [14, 9, 15], coefficient: 1 },
  ] as const;

  await Promise.all(
    gradeValues.flatMap(({ exam, course, enteredBy, values, coefficient }) =>
      students.map((enrolledStudent, index) => {
        const pendingValidation =
          exam.id === databaseExam.id && enrolledStudent.id === secondStudent.id;
        const comment = pendingValidation
          ? "Note en attente de validation."
          : values[index] < 10
            ? "Résultat à consolider."
            : "Résultat publié.";
        return prisma.grade.upsert({
          where: {
            studentId_examId: {
              studentId: enrolledStudent.id,
              examId: exam.id,
            },
          },
          update: {
            courseId: course.id,
            enteredById: enteredBy.id,
            value: values[index],
            maxValue: 20,
            coefficient,
            comment,
            published: !pendingValidation,
          },
          create: {
            studentId: enrolledStudent.id,
            courseId: course.id,
            examId: exam.id,
            enteredById: enteredBy.id,
            value: values[index],
            maxValue: 20,
            coefficient,
            comment,
            published: !pendingValidation,
          },
        });
      }),
    ),
  );

  const totalCoefficient = gradeValues.reduce((total, grade) => total + grade.coefficient, 0);
  const deliberationAverages = students.map((enrolledStudent, index) => ({
    student: enrolledStudent,
    average:
      Math.round(
        (gradeValues.reduce(
          (total, grade) => total + grade.values[index] * grade.coefficient,
          0,
        ) /
          totalCoefficient) *
          100,
      ) / 100,
  }));
  await Promise.all(
    deliberationAverages.map(({ student: enrolledStudent, average }) =>
      prisma.academicDeliberation.upsert({
        where: {
          studentId_academicYear_semester: {
            studentId: enrolledStudent.id,
            academicYear,
            semester: 3,
          },
        },
        update: {
          academicYearId: academicYearRecord.id,
          semesterId: currentSemester.id,
          average,
          decision: average >= 10 ? "SEMESTRE VALIDÉ" : "SESSION DE RATTRAPAGE",
          comment:
            average >= 10
              ? "Moyenne suffisante pour valider le semestre."
              : "Une session de rattrapage est nécessaire.",
          deliberatedAt: dateAtOffset(-2, 14),
        },
        create: {
          studentId: enrolledStudent.id,
          academicYearId: academicYearRecord.id,
          semesterId: currentSemester.id,
          academicYear,
          semester: 3,
          average,
          decision: average >= 10 ? "SEMESTRE VALIDÉ" : "SESSION DE RATTRAPAGE",
          comment:
            average >= 10
              ? "Moyenne suffisante pour valider le semestre."
              : "Une session de rattrapage est nécessaire.",
          deliberatedAt: dateAtOffset(-2, 14),
        },
      }),
    ),
  );

  const academicCalendar = [
    {
      title: "Examens du semestre 3",
      description: "Période des évaluations de contrôle continu et examens de fin de semestre.",
      entryType: "EXAMENS",
      startsAt: dateAtOffset(7, 8),
      endsAt: dateAtOffset(18, 18),
    },
    {
      title: "Vacances d’hiver",
      description: "Interruption pédagogique et fermeture des services non essentiels.",
      entryType: "VACANCES",
      startsAt: dateAtOffset(24, 8),
      endsAt: dateAtOffset(37, 18),
    },
    {
      title: "Reprise des cours",
      description: "Reprise des enseignements après les vacances d’hiver.",
      entryType: "REPRISE",
      startsAt: dateAtOffset(38, 8),
      endsAt: null,
    },
    {
      title: "Délibérations du semestre 3",
      description: "Publication des résultats et décisions des jurys pédagogiques.",
      entryType: "DÉLIBÉRATIONS",
      startsAt: dateAtOffset(-2, 14),
      endsAt: null,
    },
  ];
  await Promise.all(
    academicCalendar.map((entry) =>
      prisma.academicCalendarEntry.upsert({
        where: {
          title_academicYear_departmentId: {
            title: entry.title,
            academicYear,
            departmentId: department.id,
          },
        },
        update: {
          ...entry,
          academicYear,
          academicYearId: academicYearRecord.id,
          departmentId: department.id,
        },
        create: {
          ...entry,
          academicYear,
          academicYearId: academicYearRecord.id,
          departmentId: department.id,
        },
      }),
    ),
  );

  const exceptionalAttendance: Record<number, Record<string, AttendanceStatus>> = {
    0: { [student.id]: AttendanceStatus.EXCUSED },
    1: { [thirdStudent.id]: AttendanceStatus.ABSENT },
    4: { [secondStudent.id]: AttendanceStatus.ABSENT },
    5: { [thirdStudent.id]: AttendanceStatus.LATE },
  };
  const attendanceScenarios = scheduleEntries.map((entry, index) => {
    const groupStudents = entry.groupName === "TI2 A" ? [student, secondStudent] : [thirdStudent];
    const daysSinceClassDay = (new Date().getUTCDay() - entry.weekday + 7) % 7 || 7;
    return {
      entry,
      daysAgo: daysSinceClassDay,
      topic: `${entry.courseId} · ${entry.groupName} · ${entry.sessionType}`,
      attendees: groupStudents.map((enrolledStudent) => {
        const status = exceptionalAttendance[index]?.[enrolledStudent.id] ?? AttendanceStatus.PRESENT;
        const note =
          status === AttendanceStatus.EXCUSED
            ? "Rendez-vous médical, justificatif transmis."
            : status === AttendanceStatus.ABSENT
              ? index === 4
                ? "Retard de transport, justificatif en attente."
                : "Absence sans justificatif."
              : status === AttendanceStatus.LATE
                ? "Arrivée avec 15 minutes de retard."
                : "Présence enregistrée.";
        return { student: enrolledStudent, status, note };
      }),
    };
  });

  const seededAttendance = await Promise.all(
    attendanceScenarios.map(async ({ entry, daysAgo, topic, attendees }) => {
      const startsAt = dateAtOffset(
        -daysAgo,
        entry.startsAt.getUTCHours(),
        entry.startsAt.getUTCMinutes(),
      );
      const durationMs = entry.endsAt.getTime() - entry.startsAt.getTime();
      const endsAt = new Date(startsAt.getTime() + durationMs);
      const existing = await prisma.attendanceSession.findFirst({
        where: { scheduleEntryId: entry.id },
      });
      const sessionData = {
        courseId: entry.courseId,
        scheduleEntryId: entry.id,
        createdById: entry.courseId === courses[1].id || entry.courseId === courses[3].id
          ? secondProfessor.id
          : professor.id,
        startsAt,
        endsAt,
        topic,
      };
      const attendanceSession = existing
        ? await prisma.attendanceSession.update({
            where: { id: existing.id },
            data: sessionData,
          })
        : await prisma.attendanceSession.create({ data: sessionData });
      const records = await Promise.all(
        attendees.map(({ student: enrolledStudent, status, note }) =>
          prisma.attendanceRecord.upsert({
            where: {
              sessionId_studentId: {
                sessionId: attendanceSession.id,
                studentId: enrolledStudent.id,
              },
            },
            update: { status, note },
            create: {
              sessionId: attendanceSession.id,
              studentId: enrolledStudent.id,
              status,
              note,
            },
          }),
        ),
      );
      return { topic, records };
    }),
  );

  async function saveJustification(
    attendanceRecordId: string,
    ownerId: string,
    title: string,
    details: string,
    status: RequestStatus,
    decisionNote?: string,
  ) {
    const existing = await prisma.onlineRequest.findUnique({
      where: { attendanceRecordId },
    });
    const data = {
      ownerId,
      departmentId: department.id,
      attendanceRecordId,
      type: "ABSENCE_JUSTIFICATION",
      title,
      details,
      status,
      decisionNote,
      decidedAt: status === RequestStatus.APPROVED ? dateAtOffset(-1, 15) : null,
    };
    return existing
      ? prisma.onlineRequest.update({ where: { id: existing.id }, data })
      : prisma.onlineRequest.create({ data });
  }

  const justifiedAbsence = seededAttendance.find(
    ({ topic }) => topic === attendanceScenarios[0].topic,
  )?.records[0];
  const pendingAbsence = seededAttendance.find(
    ({ topic }) => topic === attendanceScenarios[2].topic,
  )?.records[1];
  if (!justifiedAbsence || !pendingAbsence) {
    throw new Error("Les enregistrements de présence requis pour les justificatifs sont introuvables.");
  }
  await Promise.all([
    saveJustification(
      justifiedAbsence.id,
      student.id,
      "Justificatif médical · Bases de données",
      "Consultation médicale le jour de la séance, certificat transmis au département.",
      RequestStatus.APPROVED,
      "Justificatif accepté par le département.",
    ),
    saveJustification(
      pendingAbsence.id,
      secondStudent.id,
      "Justificatif de transport · Développement web",
      "Incident sur la ligne de transport, justificatif en cours de dépôt.",
      RequestStatus.PENDING,
    ),
  ]);

  const announcement = await prisma.announcement.findFirst({
    where: { title: "Bienvenue sur ISET Space" },
  });
  if (!announcement) {
    await prisma.announcement.create({
      data: {
        title: "Bienvenue sur ISET Space",
        body: "Retrouvez vos cours, résultats et démarches dans votre espace numérique.",
        category: "SCOLARITÉ",
        createdById: director.id,
        publishedAt: new Date(),
      },
    });
  }
  const courseAnnouncement = await prisma.announcement.findFirst({
    where: {
      title: "Supports pédagogiques disponibles",
      createdById: professor.id,
    },
  });
  if (!courseAnnouncement) {
    await prisma.announcement.create({
      data: {
        title: "Supports pédagogiques disponibles",
        body: "Les supports de Bases de données sont disponibles dans l’espace de cours.",
        category: "PÉDAGOGIE",
        createdById: professor.id,
        departmentId: department.id,
        publishedAt: new Date(),
      },
    });
  }

  const eventSeeds = [
    {
      title: "Forum des stages et de l’emploi",
      description: "Rencontres entre les étudiants, les diplômés et les entreprises partenaires.",
      location: "Hall principal · ISET de Radès",
      startsAt: dateAtOffset(5, 9),
      endsAt: dateAtOffset(5, 16),
      departmentId: null,
    },
    {
      title: "Conférence · Données et intelligence artificielle",
      description: "Conférence suivie d’un échange avec les étudiants du département.",
      location: "Amphithéâtre B",
      startsAt: dateAtOffset(12, 14),
      endsAt: dateAtOffset(12, 16),
      departmentId: department.id,
    },
    {
      title: "Journée portes ouvertes",
      description: "Présentation des parcours et projets étudiants de l’établissement.",
      location: "Campus de Radès",
      startsAt: dateAtOffset(28, 9),
      endsAt: dateAtOffset(28, 15),
      departmentId: null,
    },
  ];
  await Promise.all(
    eventSeeds.map(async (event) => {
      const existing = await prisma.universityEvent.findFirst({
        where: { title: event.title, createdById: director.id },
      });
      const data = {
        ...event,
        createdById: director.id,
        status: "PUBLISHED",
      };
      return existing
        ? prisma.universityEvent.update({ where: { id: existing.id }, data })
        : prisma.universityEvent.create({ data });
    }),
  );

  const materialSeeds = [
    {
      course: courses[0],
      uploadedBy: professor,
      title: "Support · Modélisation relationnelle et SQL",
      description: "Polycopié et exercices corrigés pour le cours de bases de données.",
      mediaType: "application/pdf",
    },
    {
      course: courses[1],
      uploadedBy: secondProfessor,
      title: "TP · Développement web",
      description: "Consignes du TP et grille d’évaluation.",
      mediaType: "application/pdf",
    },
    {
      course: courses[3],
      uploadedBy: secondProfessor,
      title: "Fiche de travaux pratiques · Réseaux",
      description: "Adressage IP, sous-réseaux et configuration des équipements.",
      mediaType: "application/pdf",
    },
  ];
  await Promise.all(
    materialSeeds.map(async ({ course, uploadedBy, ...material }) => {
      const existing = await prisma.learningMaterial.findFirst({
        where: { courseId: course.id, title: material.title },
      });
      const data = {
        ...material,
        courseId: course.id,
        uploadedById: uploadedBy.id,
        storageKey: "https://www.iset.rnu.tn/",
      };
      return existing
        ? prisma.learningMaterial.update({ where: { id: existing.id }, data })
        : prisma.learningMaterial.create({ data });
    }),
  );

  const documentSeeds = [
    { owner: student, title: "Attestation de scolarité", category: "CERTIFICAT", status: "APPROVED" },
    { owner: secondStudent, title: "Convention de stage", category: "STAGE", status: "IN_REVIEW" },
    { owner: thirdStudent, title: "Relevé de notes du semestre précédent", category: "RELEVÉ", status: "AVAILABLE" },
  ];
  await Promise.all(
    documentSeeds.map(async ({ owner, ...document }) => {
      const existing = await prisma.document.findFirst({
        where: { ownerId: owner.id, title: document.title },
      });
      const data = {
        ...document,
        ownerId: owner.id,
        mediaType: "application/pdf",
        storageKey: null,
      };
      return existing
        ? prisma.document.update({ where: { id: existing.id }, data })
        : prisma.document.create({ data });
    }),
  );

  const [sofrecom, vermeg, telnet] = await Promise.all([
    prisma.company.upsert({
      where: { name: "Sofrecom Tunisie" },
      update: { sector: "Télécommunications et services numériques", location: "Tunis", departmentId: department.id },
      create: {
        name: "Sofrecom Tunisie",
        sector: "Télécommunications et services numériques",
        location: "Tunis",
        departmentId: department.id,
      },
    }),
    prisma.company.upsert({
      where: { name: "Vermeg" },
      update: { sector: "Édition logicielle et fintech", location: "Tunis", departmentId: department.id },
      create: {
        name: "Vermeg",
        sector: "Édition logicielle et fintech",
        location: "Tunis",
        departmentId: department.id,
      },
    }),
    prisma.company.upsert({
      where: { name: "Telnet Holding" },
      update: { sector: "Ingénierie et technologies", location: "Ariana", departmentId: department.id },
      create: {
        name: "Telnet Holding",
        sector: "Ingénierie et technologies",
        location: "Ariana",
        departmentId: department.id,
      },
    }),
  ]);

  async function saveOffer(data: {
    title: string;
    company: string;
    companyId: string;
    description: string;
    location: string;
    offerType: string;
    deadline: Date;
  }) {
    const existing = await prisma.internshipOffer.findFirst({
      where: { title: data.title, company: data.company },
    });
    const offerData = { ...data, published: true, departmentId: department.id };
    return existing
      ? prisma.internshipOffer.update({ where: { id: existing.id }, data: offerData })
      : prisma.internshipOffer.create({ data: offerData });
  }

  const [savedOffer, secondOffer, jobOffer] = await Promise.all([
    saveOffer({
      title: "Stage développeur web junior",
      company: "Sofrecom Tunisie",
      companyId: sofrecom.id,
      description: "Participation au développement et aux tests d’applications web.",
      location: "Tunis",
      offerType: "STAGE",
      deadline: dateAtOffset(45, 23, 59),
    }),
    saveOffer({
      title: "Stage développeuse d’applications mobiles",
      company: "Vermeg",
      companyId: vermeg.id,
      description: "Contribuer à la conception et aux tests d’une application mobile.",
      location: "Tunis",
      offerType: "STAGE",
      deadline: dateAtOffset(55, 23, 59),
    }),
    saveOffer({
      title: "Développeur logiciel junior",
      company: "Telnet Holding",
      companyId: telnet.id,
      description: "Participer à la réalisation de solutions logicielles et aux revues de code.",
      location: "Ariana",
      offerType: "EMPLOI",
      deadline: dateAtOffset(60, 23, 59),
    }),
  ]);
  await Promise.all([
    prisma.internshipApplication.upsert({
      where: { offerId_studentId: { offerId: savedOffer.id, studentId: student.id } },
      update: { status: ApplicationStatus.IN_REVIEW, message: "Candidature en cours d’étude." },
      create: {
        offerId: savedOffer.id,
        studentId: student.id,
        message: "Intéressée par le développement web et les tests.",
        status: ApplicationStatus.IN_REVIEW,
      },
    }),
    prisma.internshipApplication.upsert({
      where: { offerId_studentId: { offerId: secondOffer.id, studentId: secondStudent.id } },
      update: { status: ApplicationStatus.ACCEPTED, message: "Candidature retenue pour un entretien." },
      create: {
        offerId: secondOffer.id,
        studentId: secondStudent.id,
        message: "Projet académique réalisé en React Native.",
        status: ApplicationStatus.ACCEPTED,
      },
    }),
    prisma.internshipApplication.upsert({
      where: { offerId_studentId: { offerId: jobOffer.id, studentId: thirdStudent.id } },
      update: { status: ApplicationStatus.SUBMITTED, message: "Candidature transmise." },
      create: {
        offerId: jobOffer.id,
        studentId: thirdStudent.id,
        message: "Candidature transmise après le stage de fin d’études.",
        status: ApplicationStatus.SUBMITTED,
      },
    }),
  ]);

  const book = await prisma.libraryItem.upsert({
    where: { isbn: "978-2-212-67609-4" },
    update: { title: "Bases de données : conception et mise en œuvre" },
    create: {
      isbn: "978-2-212-67609-4",
      title: "Bases de données : conception et mise en œuvre",
      author: "Michel Dumas",
      callNumber: "005.74 DUM",
      location: "Rayon Informatique",
      totalCopies: 3,
    },
  });

  const secondBook = await prisma.libraryItem.upsert({
    where: { isbn: "978-2-10-084352-1" },
    update: { title: "Réseaux informatiques · Principes et pratique", totalCopies: 4 },
    create: {
      isbn: "978-2-10-084352-1",
      title: "Réseaux informatiques · Principes et pratique",
      author: "Andrew Tanenbaum",
      callNumber: "004.6 TAN",
      location: "Rayon Réseaux · Bâtiment central",
      totalCopies: 4,
    },
  });

  async function saveRequest(data: {
    ownerId: string;
    title: string;
    type: string;
    details: string;
    status: RequestStatus;
    decisionNote?: string;
  }) {
    const existing = await prisma.onlineRequest.findFirst({
      where: { ownerId: data.ownerId, title: data.title },
    });
    const requestData = {
      ...data,
      departmentId: department.id,
      decidedAt:
        data.status === RequestStatus.APPROVED || data.status === RequestStatus.REJECTED
          ? dateAtOffset(-1, 15)
          : null,
    };
    return existing
      ? prisma.onlineRequest.update({ where: { id: existing.id }, data: requestData })
      : prisma.onlineRequest.create({ data: requestData });
  }

  await Promise.all([
    saveRequest({
      ownerId: student.id,
      title: "Attestation de scolarité",
      type: "CERTIFICATE",
      details: `Demande d’attestation pour l’année universitaire ${academicYear}.`,
      status: RequestStatus.APPROVED,
      decisionNote: "Attestation validée par le service de scolarité.",
    }),
    saveRequest({
      ownerId: student.id,
      title: "Demande de bourse de mobilité",
      type: "FINANCIAL_AID",
      details: "Demande d’information sur les aides à la mobilité étudiante.",
      status: RequestStatus.PENDING,
    }),
    saveRequest({
      ownerId: secondStudent.id,
      title: "Convention de stage",
      type: "INTERNSHIP",
      details: "Validation de la convention de stage auprès du service concerné.",
      status: RequestStatus.IN_REVIEW,
    }),
    saveRequest({
      ownerId: thirdStudent.id,
      title: "Demande de logement universitaire",
      type: "OTHER",
      details: "Demande d’information sur les démarches de logement étudiant.",
      status: RequestStatus.PENDING,
    }),
  ]);

  const complaintSeeds = [
    {
      ownerId: student.id,
      subject: "Accès aux ressources pédagogiques",
      details: "Le lien vers une ancienne ressource de cours ne fonctionne pas.",
      status: RequestStatus.IN_REVIEW,
      resolution: null,
    },
    {
      ownerId: secondStudent.id,
      subject: "Vérification du groupe de TD",
      details: "Demande de vérification de l’affectation au groupe TI2 A.",
      status: RequestStatus.PENDING,
      resolution: null,
    },
    {
      ownerId: thirdStudent.id,
      subject: "Équipement du laboratoire",
      details: "Un poste du laboratoire 3 redémarre pendant les travaux pratiques.",
      status: RequestStatus.NEEDS_INFO,
      resolution: "Merci de préciser le numéro du poste concerné.",
    },
  ];
  await Promise.all(
    complaintSeeds.map(async (complaint) => {
      const existing = await prisma.complaint.findFirst({
        where: { ownerId: complaint.ownerId, subject: complaint.subject },
      });
      const data = { ...complaint, departmentId: department.id };
      return existing
        ? prisma.complaint.update({ where: { id: existing.id }, data })
        : prisma.complaint.create({ data });
    }),
  );

  async function saveConversation(
    subject: string,
    firstUserId: string,
    secondUserId: string,
    senderId: string,
    messageBody: string,
  ) {
    const existing = await prisma.conversation.findFirst({
      where: {
        subject,
        participants: {
          some: { userId: firstUserId },
        },
        AND: { participants: { some: { userId: secondUserId } } },
      },
    });
    const conversation =
      existing ??
      (await prisma.conversation.create({
        data: {
          subject,
          participants: {
            create: [{ userId: firstUserId }, { userId: secondUserId }],
          },
        },
      }));
    const existingMessage = await prisma.message.findFirst({
      where: { conversationId: conversation.id, body: messageBody },
    });
    if (!existingMessage) {
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          senderId,
          body: messageBody,
        },
      });
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { updatedAt: new Date() },
      });
    }
  }

  await Promise.all([
    saveConversation(
      "Bases de données · TI2 A",
      student.id,
      professor.id,
      professor.id,
      "Le support de cours et les exercices corrigés sont disponibles dans les ressources.",
    ),
    saveConversation(
      "Projet web · suivi de stage",
      secondStudent.id,
      secondProfessor.id,
      secondStudent.id,
      "Pouvez-vous confirmer la date de la prochaine séance de suivi ?",
    ),
    saveConversation(
      "TP réseaux · TI2 B",
      thirdStudent.id,
      secondProfessor.id,
      secondProfessor.id,
      "Pensez à apporter votre fiche d’adressage IP pour le prochain TP.",
    ),
    saveConversation(
      "Coordination pédagogique · semestre 3",
      professor.id,
      departmentHead.id,
      professor.id,
      "Les notes du contrôle continu sont saisies et prêtes pour validation.",
    ),
  ]);

  const libraryLoans = [
    { itemId: book.id, borrowerId: student.id, status: "BORROWED" as const, dueAt: dateAtOffset(12, 23, 59) },
    { itemId: secondBook.id, borrowerId: secondStudent.id, status: "REQUESTED" as const, dueAt: null },
    { itemId: secondBook.id, borrowerId: thirdStudent.id, status: "RETURNED" as const, dueAt: dateAtOffset(-3, 23, 59) },
  ];
  await Promise.all(
    libraryLoans.map(async (loan) => {
      const existing = await prisma.libraryLoan.findFirst({
        where: { itemId: loan.itemId, borrowerId: loan.borrowerId },
      });
      return existing
        ? prisma.libraryLoan.update({ where: { id: existing.id }, data: loan })
        : prisma.libraryLoan.create({ data: loan });
    }),
  );

  const notificationSeeds = [
    { user: student, title: "Résultats disponibles", body: "Une nouvelle note de contrôle continu est publiée.", href: "/notes" },
    { user: secondStudent, title: "Justificatif en cours de traitement", body: "Votre demande concernant l’absence est en attente.", href: "/absences" },
    { user: thirdStudent, title: "Prochain examen", body: "Consultez la date de l’évaluation de réseaux.", href: "/examens" },
    { user: professor, title: "Saisie des notes", body: "Les résultats du semestre sont prêts pour validation.", href: "/notes" },
    { user: secondProfessor, title: "Nouveau message étudiant", body: "Un étudiant a envoyé une question sur le suivi de stage.", href: "/messagerie" },
    { user: departmentHead, title: "Demandes à traiter", body: "Des demandes et réclamations attendent votre examen.", href: "/chef-departement/validations" },
    { user: director, title: "Activité de l’établissement", body: "Le calendrier du semestre a été mis à jour.", href: "/directeur/evenements" },
  ];
  await Promise.all(
    notificationSeeds.map(async ({ user: recipient, ...notification }) => {
      const existing = await prisma.notification.findFirst({
        where: { userId: recipient.id, title: notification.title },
      });
      const data = { ...notification, userId: recipient.id, readAt: null };
      return existing
        ? prisma.notification.update({ where: { id: existing.id }, data })
        : prisma.notification.create({ data });
    }),
  );

  console.info("Démo ISET Space prête. Les comptes utilisent DEMO_PASSWORD ou ahmed123.");
}

main()
  .catch((error: unknown) => {
    console.error("Échec du seed ISET Space", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
