import { desc } from "drizzle-orm";
import { db } from "@/db";
import { contactInquiries } from "@/db/schema";
import { setInquiryStatus } from "@/actions/contact";
import { redactCredentials } from "@/lib/contact-safety";
import { Badge, Empty, Icon, PageHead } from "@/components/ui";

export const dynamic = "force-dynamic";

export const metadata = { title: "Messages" };

function fmt(d: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export default async function PlatformMessagesPage() {
  const rows = await db
    .select()
    .from(contactInquiries)
    .orderBy(desc(contactInquiries.createdAt))
    .limit(100);

  const newCount = rows.filter((r) => r.status === "new").length;

  return (
    <div className="space-y-6">
      <PageHead
        title="Messages"
        sub={`${rows.length} contact enquiry${rows.length === 1 ? "" : "ies"} · ${newCount} new`}
      />

      {rows.length === 0 ? (
        <div className="card">
          <Empty
            icon="mail"
            title="No contact messages yet"
            sub="Messages submitted through the public contact form will appear here."
          />
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => {
            const { text: displayMessage, found: credentialHidden } = redactCredentials(row.message);
            return (
            <article key={row.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[15px] font-bold text-ink">{row.subject}</h2>
                    <Badge tone={row.status === "new" ? "amber" : "green"}>
                      {row.status === "new" ? "New" : "Handled"}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-xs text-muted">
                    {row.name} · <a href={`mailto:${row.email}`} className="font-semibold text-forest underline">{row.email}</a>
                    {row.institution ? ` · ${row.institution}` : ""} · {fmt(row.createdAt)}
                  </p>
                </div>
                <form action={setInquiryStatus}>
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="status" value={row.status === "new" ? "handled" : "new"} />
                  <button type="submit" className="btn-ghost btn-sm">
                    <Icon name={row.status === "new" ? "check" : "refresh"} className="h-3.5 w-3.5" />
                    {row.status === "new" ? "Mark handled" : "Reopen"}
                  </button>
                </form>
              </div>
              <p className="mt-4 whitespace-pre-line rounded-[10px] bg-paper px-4 py-3 text-sm leading-7 text-inksoft">
                {displayMessage}
              </p>
              {credentialHidden && (
                <p className="mt-2 text-xs font-semibold text-danger">
                  Credential-like text was hidden for safety. If a real password was shared, ask the sender to rotate it.
                </p>
              )}
            </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
