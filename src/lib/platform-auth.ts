import "server-only";
import { redirect } from "next/navigation";
import { getSessionUser, logAudit } from "./auth";
import {
  PLATFORM_OWNER_USER_ID,
  isPlatformAdminUser,
} from "./platform-identity";

export { PLATFORM_OWNER_USER_ID, isPlatformAdminUser };

export async function getPlatformAdminUser() {
  const user = await getSessionUser();
  return isPlatformAdminUser(user) ? user : null;
}

export async function requirePlatformAdmin() {
  const user = await getSessionUser();

  if (!user) redirect("/login?next=%2Fsuperadmin");
  if (!isPlatformAdminUser(user)) {
    await logAudit(user.id, "Unauthorized platform access attempt", "auth", undefined, `role=${user.role}`);
    redirect("/dashboard");
  }

  return user;
}

export async function requirePlatformAdminOrThrow() {
  const user = await getSessionUser();

  if (!isPlatformAdminUser(user)) {
    throw new Response("Forbidden", { status: 403 });
  }

  return user;
}
