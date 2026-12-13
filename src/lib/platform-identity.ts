import "server-only";

export const PLATFORM_OWNER_USER_ID = 1;

type PlatformIdentity = {
  id: number;
  email: string;
  role: string;
} | null;

function configuredOwnerEmail() {
  return process.env.SUPERADMIN_EMAIL?.trim().toLowerCase() || null;
}

export function isPlatformAdminUser(user: PlatformIdentity): boolean {
  if (!user || user.id !== PLATFORM_OWNER_USER_ID) return false;

  const ownerEmail = configuredOwnerEmail();
  if (!ownerEmail) return false;

  return (
    user.role === "admin" &&
    user.email.trim().toLowerCase() === ownerEmail
  );
}