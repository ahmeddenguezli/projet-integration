import { AppShell } from "@/components/portal/AppShell";
import { StudentDashboard } from "@/components/student/StudentDashboard";
import {
  studentAccount,
  studentContext,
  studentHelp,
  studentNav,
  studentRail,
} from "@/lib/student";

export default function Home() {
  return (
    <AppShell
      account={studentAccount}
      nav={studentNav}
      rail={studentRail}
      help={studentHelp}
      context={studentContext}
    >
      <StudentDashboard />
    </AppShell>
  );
}
