import Link from "next/link";
import { desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { Badge, Empty, Icon, PageHead } from "@/components/ui";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

export default async function PlatformAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim().slice(0, 100);
  const requestedPage = Number(sp.page);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const pattern = `%${q}%`;
  const condition = q
    ? or(
        ilike(auditLogs.action, pattern),
        ilike(auditLogs.entity, pattern),
        ilike(auditLogs.details, pattern),
        ilike(users.name, pattern),
        ilike(users.email, pattern),
      )
    : sql`true`;

  const [countRows, rows] = await Promise.all([
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.userId))
      .where(condition),
    db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entity: auditLogs.entity,
        entityId: auditLogs.entityId,
        details: auditLogs.details,
        createdAt: auditLogs.createdAt,
        actor: users.name,
        actorEmail: users.email,
        schoolId: auditLogs.schoolId,
      })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.userId))
      .where(condition)
      .orderBy(desc(auditLogs.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
  ]);

  const total = countRows[0]?.c ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (nextPage > 1) params.set("page", String(nextPage));
    const query = params.toString();
    return query ? `/superadmin/audit?${query}` : "/superadmin/audit";
  };

  return (
    <div className="space-y-6">
      <PageHead
        title="Audit logs"
        sub={`Sensitive administrative actions across the platform · ${total.toLocaleString("en-IN")} matching events`}
      />
      <form method="get" className="card flex gap-2.5 p-3.5">
        <div className="relative flex-1">
          <Icon name="search" className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
          <input name="q" defaultValue={q} placeholder="Search action, actor or entity" className="inp pl-9" />
        </div>
        <button className="btn-ghost btn-sm" type="submit">Search</button>
      </form>

      <section className="card overflow-hidden">
        {rows.length === 0 ? <Empty icon="shield" title="No audit events found" /> : (
          <div className="overflow-x-auto">
            <table className="tbl min-w-[860px]">
              <thead><tr><th>When</th><th>Action</th><th>Actor</th><th>Entity</th><th>School</th><th>Details</th></tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap text-xs text-inksoft">
                      {new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(row.createdAt)}
                    </td>
                    <td><Badge tone={row.action.toLowerCase().includes("delet") || row.action.toLowerCase().includes("suspend") ? "red" : "gray"}>{row.action}</Badge></td>
                    <td className="text-xs">{row.actor ?? "System"}{row.actorEmail ? <div className="text-muted">{row.actorEmail}</div> : null}</td>
                    <td className="text-xs">{row.entity ?? "—"}{row.entityId ? ` #${row.entityId}` : ""}</td>
                    <td className="text-xs">#{row.schoolId}</td>
                    <td className="max-w-[280px] truncate text-xs text-inksoft" title={row.details ?? ""}>{row.details ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {totalPages > 1 && (
        <nav className="flex items-center justify-between gap-3 text-sm" aria-label="Audit log pagination">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="btn-ghost btn-sm">← Previous</Link>
          ) : (
            <span />
          )}
          <span className="text-xs font-semibold text-muted">
            Page {Math.min(page, totalPages)} of {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={pageHref(page + 1)} className="btn-ghost btn-sm">Next →</Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
