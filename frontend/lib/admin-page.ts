import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getAdminContext, type AdminContext } from "@/lib/admin";
import { guestAdminPolicyRedirect } from "@/lib/admin-policy-redirect";

/** Send a caller with no admin grant to the same place the admin layout does. */
export async function denyAdminPage(): Promise<never> {
  const pathname = (await headers()).get("x-pathname") ?? "";
  redirect(guestAdminPolicyRedirect(pathname) ?? "/login?next=/admin");
}

/**
 * Access check for a page under /admin. Call it before the page reads
 * anything: the layout and the page render at the same time, so the
 * layout's own redirect does not stop the page from loading.
 *
 * Pass `communityId` on pages about one artist. Admins of other artists
 * then get a 404; super-admins may open any artist.
 */
export async function requireAdminPage(communityId?: string): Promise<AdminContext> {
  const ctx = await getAdminContext();
  if (!ctx) return denyAdminPage();
  if (
    communityId !== undefined &&
    !ctx.isSuperAdmin &&
    !ctx.communities.includes(communityId)
  ) {
    notFound();
  }
  return ctx;
}
