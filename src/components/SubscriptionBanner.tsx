import { Icon } from "@/components/ui";
import type { SubscriptionSummary } from "@/lib/subscriptions";

function formatDate(value: Date | string | null): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kathmandu",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

/**
 * School-admin subscription status banner: 14-day expiry warning, 7-day grace
 * notice, and a clear read-only notice once grace has ended.
 */
export function SubscriptionBanner({ summary }: { summary: SubscriptionSummary }) {
  const readOnly =
    !summary.isWritable && summary.state !== "exempt" && summary.state !== "active" && summary.state !== "trial";
  const atLimit = summary.studentLimit != null && summary.studentCount >= summary.studentLimit;

  if (!readOnly && !summary.isGrace && !summary.isExpiringSoon && !atLimit) return null;

  let tone = "border-saffron/40 bg-saffron-soft/60 text-inksoft";
  let title = "";
  let body = "";
  let icon: "calendar" | "shield" = "calendar";

  if (readOnly) {
    tone = "border-danger/40 bg-danger-soft/60 text-ink";
    icon = "shield";
    title = "Workspace is read-only";
    if (summary.state === "suspended") {
      body = "Your school's subscription is suspended. You can still sign in, view records and export data, but changes are disabled until the platform administrator reactivates the plan.";
    } else if (summary.state === "pending") {
      body = `Your school's subscription starts on ${formatDate(summary.effectiveEnd)}. The workspace is read-only until then.`;
    } else if (summary.state === "none") {
      body = "No subscription plan is assigned to your school yet. Signing in, viewing records and exports still work; changes are disabled until the platform administrator assigns a plan.";
    } else {
      body = `Your school's subscription expired on ${formatDate(summary.effectiveEnd)} and the grace period ended on ${formatDate(summary.graceEndsAt)}. Signing in, viewing records and exports still work; changes are disabled until the plan is renewed. Existing data is never deleted.`;
    }
  } else if (summary.isGrace) {
    tone = "border-danger/30 bg-danger-soft/40 text-ink";
    icon = "shield";
    title = "Subscription expired — grace period active";
    body = `The plan expired on ${formatDate(summary.effectiveEnd)}. Full access continues during the grace period, which ends on ${formatDate(summary.graceEndsAt)} (${summary.graceDaysRemaining ?? 0} day(s) left). After that the workspace becomes read-only until renewed.`;
  } else if (summary.isExpiringSoon) {
    title = "Subscription expiring soon";
    body = `The ${summary.planName ?? "current"} plan expires in ${summary.daysRemaining ?? 0} day(s) on ${formatDate(summary.effectiveEnd)}. Renew before then to avoid a read-only workspace.`;
  } else if (atLimit) {
    tone = "border-line bg-surface text-inksoft";
    title = "Student limit reached";
    body = `Your ${summary.planName ?? "current"} plan allows ${summary.studentLimit} active students and ${summary.studentCount} are enrolled. Archive a student or upgrade the plan before adding another.`;
  }

  return (
    <div className={`no-print mb-5 flex items-start gap-3 rounded-xl border px-4 py-3 ${tone}`} role="status">
      <Icon name={icon} className="mt-0.5 h-4.5 w-4.5 shrink-0" />
      <div className="min-w-0 text-sm">
        <p className="font-bold">{title}</p>
        <p className="mt-0.5 leading-5">{body}</p>
      </div>
    </div>
  );
}
