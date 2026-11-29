import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";

export async function GET(request: Request) {
  if (!request.headers.get("cookie")) return NextResponse.json({ user: null });
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ user: null });

  const { user } = session;
  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      departmentId: user.departmentId,
      departmentName: user.department?.name ?? null,
      studentNumber: user.studentNumber,
      staffNumber: user.staffNumber,
      program: user.program,
      yearLevel: user.yearLevel,
      groupName: user.groupName,
    },
  });
}
