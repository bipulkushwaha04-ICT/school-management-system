import { fmtDate } from "@/lib/grading";
import { formatDual } from "@/lib/bs-date";

/** Displays BS + AD when enabled, otherwise the existing AD format. */
export function DualDate({
  date,
  bsEnabled,
  className,
}: {
  date: string | Date | null | undefined;
  bsEnabled: boolean;
  className?: string;
}) {
  if (!date) return <span className={className}>—</span>;
  if (!bsEnabled) return <span className={className}>{fmtDate(date)}</span>;
  return <span className={className}>{formatDual(date)}</span>;
}
