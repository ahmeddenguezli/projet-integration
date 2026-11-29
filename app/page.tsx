import { redirect } from "next/navigation";
import { AppShell } from "@/components/portal/AppShell";
import { StudentDashboard } from "@/components/student/StudentDashboard";
import { getCurrentSession } from "@/lib/auth";
import { dashboardHrefForRole, workspaceForSessionUser } from "@/lib/workspace-session";

export const instant = false;

export default async function Home() {
  const session = await getCurrentSession();
  if (!session) redirect("/connexion");
  if (session.user.role !== "STUDENT") redirect(dashboardHrefForRole(session.user.role));
  const workspace = workspaceForSessionUser(session.user);

  return (
    <AppShell
      account={workspace.account}
      nav={workspace.nav}
      rail={workspace.nav.filter((item) => item.href === workspace.nav[0].href || item.href.includes("cours") || item.href.includes("notes"))}
      help={workspace.help}
      context={workspace.context}
      profileHref="/profil"
    >
      <StudentDashboard
        user={{
          name: session.user.name,
          program: session.user.program,
          yearLevel: session.user.yearLevel,
          groupName: session.user.groupName,
        }}
      />
    </AppShell>
  );
}
