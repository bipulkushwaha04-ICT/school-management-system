import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requirePlatformAdmin } from "@/lib/platform-auth";
import { changePassword, logout } from "@/actions/auth";
import { fmtDate } from "@/lib/grading";
import { PageHead, Badge, Field, Icon } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function PlatformProfilePage() {
  const user = await requirePlatformAdmin();
  const [me] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, user.id), eq(users.schoolId, user.schoolId)))
    .limit(1);

  return (
    <>
      <PageHead title="My Profile" sub="Platform owner account and security" />

      <div className="grid lg:grid-cols-2 gap-3.5">
        <div className="card p-5">
          <div className="flex items-center gap-4 mb-5">
            <span className="w-14 h-14 rounded-2xl bg-forest text-white flex items-center justify-center text-xl font-extrabold">
              {user.name[0]}
            </span>
            <div>
              <div className="font-bold text-ink text-lg">{user.name}</div>
              <div className="flex items-center gap-2 mt-1">
                <Badge tone="green">Platform owner</Badge>
                {me?.lastLoginAt && (
                  <span className="text-[11px] text-muted">
                    Last login {fmtDate(me.lastLoginAt)}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-3.5">
            <Field label="Email">
              <input value={user.email} readOnly disabled className="inp" />
            </Field>
            <div className="flex items-center justify-between pt-1">
              <form action={logout}>
                <button type="submit" className="btn-danger">
                  <Icon name="logout" className="w-4 h-4" /> Sign out
                </button>
              </form>
            </div>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="font-bold text-sm text-ink mb-1">Change password</h3>
          <p className="text-xs text-muted mb-4">
            Minimum 8 characters. Your session stays active after changing it.
          </p>
          <form action={changePassword} className="space-y-3.5">
            <Field label="Current password">
              <input name="current" type="password" required autoComplete="current-password" className="inp" />
            </Field>
            <Field label="New password">
              <input name="next" type="password" required minLength={8} autoComplete="new-password" className="inp" />
            </Field>
            <Field label="Confirm new password">
              <input name="confirm" type="password" required minLength={8} autoComplete="new-password" className="inp" />
            </Field>
            <button className="btn-primary">
              <Icon name="lock" className="w-4 h-4" /> Update password
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
