"use client";

import { useState } from "react";
import { Icon } from "@/components/ui";

const roles = [
  { id: "admin", label: "Administrator" },
  { id: "teacher", label: "Teacher" },
  { id: "student", label: "Student" },
  { id: "parent", label: "Parent" },
  { id: "platform", label: "Super Admin" },
] as const;

type RoleId = (typeof roles)[number]["id"];

function MiniSidebar({ active, role }: { active: string; role: RoleId }) {
  const items: Record<RoleId, string[]> = {
    admin: ["Dashboard", "Students", "Teachers", "Attendance", "Examinations", "Fees", "Reports"],
    teacher: ["Dashboard", "My classes", "Attendance", "Mark entry", "Results", "Notes"],
    student: ["Dashboard", "Attendance", "Results", "Fees", "Notes", "Notices"],
    parent: ["Dashboard", "Attendance", "Results", "Fees", "Notices"],
    platform: ["Overview", "Schools", "Users", "Subscriptions", "Plans", "Audit logs"],
  };
  return (
    <aside className="hidden w-36 shrink-0 border-r border-line bg-[#fbfbf8] p-3 sm:block">
      <div className="flex items-center gap-2 px-1">
        <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-forest text-[10px] font-extrabold text-white">S</span>
        <span className="text-[10px] font-extrabold tracking-[-0.01em] text-ink">SikhyaSetu</span>
      </div>
      <div className="mt-4 space-y-0.5">
        {items[role].map((item) => (
          <div
            key={item}
            className={`rounded-md px-2 py-1.5 text-[9.5px] font-semibold ${
              item === active ? "bg-forest text-white" : "text-muted"
            }`}
          >
            {item}
          </div>
        ))}
      </div>
    </aside>
  );
}

function Tile({ label, value, sub, tone = "green" }: { label: string; value: string; sub?: string; tone?: "green" | "amber" | "blue" | "plain" }) {
  const tones = {
    green: "bg-forest-soft text-forest",
    amber: "bg-saffron-soft text-saffron-dark",
    blue: "bg-info-soft text-info",
    plain: "bg-paper text-ink",
  };
  return (
    <div className="rounded-lg border border-line bg-white p-3">
      <div className="text-[9px] font-bold uppercase tracking-[0.1em] text-muted">{label}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-lg font-extrabold tracking-[-0.02em] text-ink">{value}</span>
        {sub && <span className={`rounded-full px-1.5 py-0.5 text-[8px] font-bold ${tones[tone]}`}>{sub}</span>}
      </div>
    </div>
  );
}

function AdminMock() {
  return (
    <div className="min-w-0 flex-1 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">School overview</div>
          <div className="mt-0.5 text-base font-extrabold tracking-[-0.02em] text-ink">Good morning, Principal</div>
        </div>
        <span className="rounded-full bg-forest-soft px-2.5 py-1 text-[9px] font-bold text-forest">2082/83 · Active</span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Tile label="Students" value="428" sub="on roll" />
        <Tile label="Attendance today" value="94%" sub="+2%" tone="green" />
        <Tile label="Pending results" value="2" sub="exams" tone="amber" />
        <Tile label="Fees collected" value="Rs 3.4L" sub="this month" tone="blue" />
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="rounded-lg border border-line bg-white p-3.5">
          <div className="flex items-center justify-between">
            <div className="text-[10px] font-bold text-ink">Today&apos;s register</div>
            <div className="text-[9px] font-semibold text-forest">Open register →</div>
          </div>
          <div className="mt-2.5 space-y-1.5">
            {[
              ["Class 8 · A", "36 students", "94%"],
              ["Class 9 · A", "32 students", "91%"],
              ["Class 10 · A", "29 students", "97%"],
            ].map(([cls, count, pct]) => (
              <div key={cls} className="flex items-center justify-between rounded-md bg-[#fbfbf8] px-2.5 py-2">
                <div>
                  <div className="text-[10px] font-bold text-ink">{cls}</div>
                  <div className="text-[8.5px] text-muted">{count}</div>
                </div>
                <span className="text-[10px] font-extrabold text-forest">{pct}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-line bg-white p-3.5">
          <div className="text-[10px] font-bold text-ink">Upcoming</div>
          <div className="mt-2.5 space-y-2">
            {[
              ["First Terminal Exam", "12 Mar"],
              ["Staff meeting", "15 Mar"],
              ["Result publication", "28 Mar"],
            ].map(([title, date]) => (
              <div key={title} className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-forest text-[8px] font-bold text-white">{date.split(" ")[0]}</span>
                <div className="min-w-0">
                  <div className="truncate text-[9.5px] font-bold text-ink">{title}</div>
                  <div className="text-[8.5px] text-muted">{date}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function TeacherMock() {
  return (
    <div className="min-w-0 flex-1 p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Teacher workspace</div>
          <div className="mt-0.5 text-base font-extrabold tracking-[-0.02em] text-ink">My classes today</div>
        </div>
        <span className="rounded-full bg-saffron-soft px-2.5 py-1 text-[9px] font-bold text-saffron-dark">3 periods</span>
      </div>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
        {[
          ["Class 8 · A", "Mathematics", "36 students"],
          ["Class 9 · A", "Mathematics", "32 students"],
          ["Class 10 · A", "Optional Maths", "29 students"],
        ].map(([cls, sub, count]) => (
          <div key={cls} className="rounded-lg border border-line bg-white p-3">
            <div className="text-[9px] font-bold uppercase tracking-wide text-muted">{cls}</div>
            <div className="mt-1 text-[11px] font-extrabold text-ink">{sub}</div>
            <div className="mt-0.5 text-[9px] text-muted">{count}</div>
            <div className="mt-3 flex gap-1.5">
              <span className="rounded-md bg-forest px-2 py-1 text-[8px] font-bold text-white">Attendance</span>
              <span className="rounded-md border border-line px-2 py-1 text-[8px] font-bold text-inksoft">Marks</span>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-line bg-white p-3.5">
          <div className="text-[10px] font-bold text-ink">Marks to enter</div>
          <div className="mt-2 space-y-2">
            {["Class 8 · Mathematics", "Class 9 · Mathematics"].map((x) => (
              <div key={x} className="flex items-center justify-between rounded-md bg-[#fbfbf8] px-2.5 py-2">
                <span className="text-[9.5px] font-semibold text-ink">{x}</span>
                <span className="rounded-full bg-saffron-soft px-2 py-0.5 text-[8px] font-bold text-saffron-dark">Pending</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-line bg-white p-3.5">
          <div className="text-[10px] font-bold text-ink">Today&apos;s attendance</div>
          <div className="mt-3 flex items-center gap-3">
            <div className="text-2xl font-extrabold tracking-[-0.03em] text-forest">94%</div>
            <div className="text-[9px] leading-4 text-muted">34 present<br />2 absent</div>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-paper">
            <div className="h-full w-[94%] rounded-full bg-forest" />
          </div>
        </div>
      </div>
    </div>
  );
}

function StudentMock() {
  return (
    <div className="min-w-0 flex-1 p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Student portal</div>
          <div className="mt-0.5 text-base font-extrabold tracking-[-0.02em] text-ink">My school week</div>
        </div>
        <span className="rounded-full bg-forest-soft px-2.5 py-1 text-[9px] font-bold text-forest">Class 8 · A</span>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-lg border border-line bg-white p-3.5">
          <div className="text-[10px] font-bold text-ink">Attendance</div>
          <div className="mt-4 flex items-center justify-center">
            <div className="relative flex h-24 w-24 items-center justify-center rounded-full" style={{ background: "conic-gradient(#0f5138 0 92%, #e6f0ea 92% 100%)" }}>
              <div className="flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full bg-white">
                <span className="text-lg font-extrabold text-ink">92%</span>
                <span className="text-[8px] font-bold uppercase tracking-wide text-muted">present</span>
              </div>
            </div>
          </div>
        </div>
        <div className="rounded-lg border border-line bg-white p-3.5">
          <div className="text-[10px] font-bold text-ink">Latest results</div>
          <div className="mt-3 space-y-2.5">
            {[
              ["Mathematics", "88", "A"],
              ["Science", "76", "B+"],
              ["English", "82", "A"],
              ["Nepali", "79", "B+"],
            ].map(([sub, mark, grade]) => (
              <div key={sub} className="flex items-center gap-2">
                <span className="w-20 text-[9px] font-semibold text-inksoft">{sub}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper">
                  <div className="h-full rounded-full bg-forest" style={{ width: `${Number(mark)}%` }} />
                </div>
                <span className="w-6 text-right text-[9px] font-extrabold text-ink">{mark}</span>
                <span className="w-6 rounded bg-forest-soft px-1 text-center text-[8px] font-bold text-forest">{grade}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-3 rounded-lg border border-line bg-white p-3.5">
        <div className="flex items-center justify-between">
          <div className="text-[10px] font-bold text-ink">Notice board</div>
          <span className="text-[8.5px] font-bold text-forest">View all →</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <span className="rounded-md bg-saffron-soft px-2 py-1 text-[8.5px] font-bold text-saffron-dark">Important · Exam routine published</span>
          <span className="rounded-md bg-forest-soft px-2 py-1 text-[8.5px] font-bold text-forest">Class 8 · Science notes uploaded</span>
        </div>
      </div>
    </div>
  );
}

function ParentMock() {
  return (
    <div className="min-w-0 flex-1 p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Parent portal</div>
          <div className="mt-0.5 text-base font-extrabold tracking-[-0.02em] text-ink">Aarav&apos;s school snapshot</div>
        </div>
        <span className="rounded-full border border-line bg-white px-2.5 py-1 text-[9px] font-bold text-inksoft">Class 8 · A</span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Tile label="Attendance" value="92%" sub="this month" />
        <Tile label="Latest result" value="A" sub="GPA 3.6" tone="green" />
        <Tile label="Fees due" value="Rs 0" sub="paid" tone="blue" />
        <Tile label="New notices" value="2" sub="unread" tone="amber" />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-line bg-white p-3.5">
          <div className="text-[10px] font-bold text-ink">Recent attendance</div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {["P", "P", "P", "L", "P", "P", "A", "P", "P", "P"].map((s, i) => (
              <span key={i} className={`flex h-7 w-7 items-center justify-center rounded-md text-[9px] font-bold ${s === "P" ? "bg-forest-soft text-forest" : s === "L" ? "bg-saffron-soft text-saffron-dark" : "bg-danger-soft text-danger"}`}>{s}</span>
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-line bg-white p-3.5">
          <div className="text-[10px] font-bold text-ink">School updates</div>
          <div className="mt-2.5 space-y-2">
            <div className="rounded-md bg-[#fbfbf8] px-2.5 py-2 text-[9px] font-semibold text-ink">Parent–teacher meeting on Saturday</div>
            <div className="rounded-md bg-[#fbfbf8] px-2.5 py-2 text-[9px] font-semibold text-ink">Unit test results published</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PlatformMock() {
  return (
    <div className="min-w-0 flex-1 p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Platform control</div>
          <div className="mt-0.5 text-base font-extrabold tracking-[-0.02em] text-ink">Schools across SikhyaSetu</div>
        </div>
        <span className="rounded-full bg-forest-soft px-2.5 py-1 text-[9px] font-bold text-forest">Super Admin</span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Tile label="Schools" value="12" sub="3 pending" tone="amber" />
        <Tile label="Active plans" value="4" sub="configured" tone="green" />
        <Tile label="School users" value="1,284" sub="all roles" tone="blue" />
        <Tile label="Open tickets" value="0" sub="contact inbox" />
      </div>
      <div className="mt-3 rounded-lg border border-line bg-white p-3.5">
        <div className="flex items-center justify-between">
          <div className="text-[10px] font-bold text-ink">Recent schools</div>
          <span className="text-[8.5px] font-bold text-forest">Manage schools →</span>
        </div>
        <div className="mt-2.5 space-y-1.5">
          {[
            ["Shree Jana Jagriti Secondary School", "SJJS-001", "Active"],
            ["Himalaya Public School", "HPS-002", "Pending"],
            ["Valley View Academy", "VVA-003", "Active"],
          ].map(([name, code, status]) => (
            <div key={code} className="flex items-center justify-between rounded-md bg-[#fbfbf8] px-2.5 py-2">
              <div>
                <div className="text-[9.5px] font-bold text-ink">{name}</div>
                <div className="text-[8.5px] text-muted">{code}</div>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-[8px] font-bold ${status === "Active" ? "bg-forest-soft text-forest" : "bg-saffron-soft text-saffron-dark"}`}>{status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ProductPreview({ dark = false }: { dark?: boolean }) {
  const [role, setRole] = useState<RoleId>("admin");
  const activeLabel = roles.find((r) => r.id === role)?.label ?? "Administrator";
  const sidebarActive: Record<RoleId, string> = {
    admin: "Dashboard",
    teacher: "Dashboard",
    student: "Dashboard",
    parent: "Dashboard",
    platform: "Overview",
  };

  return (
    <div className={dark ? "text-paper" : "text-ink"}>
      <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Product preview by role">
        {roles.map((r) => (
          <button
            key={r.id}
            type="button"
            role="tab"
            aria-selected={role === r.id}
            onClick={() => setRole(r.id)}
            className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
              role === r.id
                ? dark
                  ? "bg-paper text-forest-deep"
                  : "bg-forest text-white"
                : dark
                  ? "border border-paper/20 text-paper/70 hover:bg-paper/10"
                  : "border border-line bg-surface text-inksoft hover:bg-forest-mist"
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      <div className={`overflow-hidden rounded-[16px] border shadow-[var(--shadow-pop)] ${dark ? "border-paper/15 bg-white text-ink" : "border-line bg-white"}`} role="tabpanel" aria-label={`${activeLabel} dashboard preview`}>
        <div className="flex items-center gap-2 border-b border-line bg-[#fbfbf8] px-3.5 py-2.5">
          <span className="h-2 w-2 rounded-full bg-[#e5a09a]" />
          <span className="h-2 w-2 rounded-full bg-[#e8c27d]" />
          <span className="h-2 w-2 rounded-full bg-[#9cc4a9]" />
          <span className="ml-2 flex-1 truncate rounded-md border border-line bg-white px-2.5 py-1 text-[8.5px] font-semibold text-muted">
            app.sikhyasetu.com/{role === "platform" ? "superadmin" : "dashboard"}
          </span>
        </div>
        <div className="flex min-h-[330px]">
          <MiniSidebar active={sidebarActive[role]} role={role} />
          {role === "admin" && <AdminMock />}
          {role === "teacher" && <TeacherMock />}
          {role === "student" && <StudentMock />}
          {role === "parent" && <ParentMock />}
          {role === "platform" && <PlatformMock />}
        </div>
      </div>
      <p className={`mt-2.5 text-[10.5px] ${dark ? "text-paper/45" : "text-muted"}`}>
        Product interface preview with sample data. Live views use your school&apos;s records.
      </p>
    </div>
  );
}
