import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/portal/AppShell";
import { WorkspacePage } from "@/components/portal/WorkspacePage";
import { getCurrentSession } from "@/lib/auth";
import { dashboardHrefForRole, workspaceForSessionUser } from "@/lib/workspace-session";
import {
  getRoleProfileHref,
  getWorkspaceBySegment,
  getWorkspacePage,
} from "@/lib/workspaces";

export const instant = false;

export default async function PortalRoute({
  params,
}: {
  params: Promise<{ segments: string[] }>;
}) {
  const { segments } = await params;
  const session = await getCurrentSession();
  if (!session) redirect("/connexion");

  const selectedWorkspace = getWorkspaceBySegment(segments[0]);
  const userWorkspace = workspaceForSessionUser(session.user);
  if (selectedWorkspace && selectedWorkspace.role !== userWorkspace.role) {
    redirect(dashboardHrefForRole(session.user.role));
  }
  const workspace = selectedWorkspace ?? userWorkspace;
  const role = workspace.role;
  const pageSegment = selectedWorkspace ? segments[1] : segments[0];
  const pageSlug = pageSegment === "profil" ? "profile" : pageSegment;
  const page = pageSlug ? getWorkspacePage(role, pageSlug) : null;
  const currentHref = selectedWorkspace
    ? `/${workspace.segment}${pageSegment ? `/${pageSegment}` : ""}`
    : `/${pageSegment}`;
  const rail = workspace.nav.filter(
    (item) =>
      item.href === workspace.nav[0].href ||
      item.href.includes("emploi") ||
      item.href.includes("cours") ||
      item.href.includes("notes") ||
      item.href === currentHref,
  );

  if (pageSlug && !page) notFound();

  return (
    <AppShell
      account={workspace.account}
      nav={workspace.nav}
      rail={rail}
      help={workspace.help}
      context={workspace.context}
      profileHref={getRoleProfileHref(workspace)}
    >
      <WorkspacePage workspace={workspace} page={page ?? null} />
    </AppShell>
  );
}
