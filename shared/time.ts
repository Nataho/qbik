export function formatTime(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const totalCs = Math.floor(safe / 10);
  const cs = totalCs % 100;
  const totalSeconds = Math.floor(totalCs / 100);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  const fractional = String(cs).padStart(2, "0");

  if (minutes > 0) {
    return `${minutes}:${String(seconds).padStart(2, "0")}.${fractional}`;
  }
  return `${seconds}.${fractional}`;
}

export function formatStat(value: number | "dnf" | null | undefined): string {
  if (value === null || value === undefined) return "—";
  if (value === "dnf") return "DNF";
  return formatTime(value);
}

export function formatSolve(solve: {
  rawMs: number;
  penalty: "none" | "plus2" | "dnf";
}): string {
  if (solve.penalty === "dnf") return "DNF";
  if (solve.penalty === "plus2") return `${formatTime(solve.rawMs + 2000)}+`;
  return formatTime(solve.rawMs);
}

export function formatDateTime(epochMs: number): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(epochMs));
}

export function formatDate(epochMs: number): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
  }).format(new Date(epochMs));
}

export function formatDateRange(startedAt: number, endedAt: number | null): string {
  const start = formatDate(startedAt);
  if (endedAt === null) return `${start} · now`;
  const end = formatDate(endedAt);
  if (start === end) return start;
  return `${start} – ${end}`;
}

export function formatRelativeExpiry(expiresAt: number, now = Date.now()): string {
  const remaining = Math.max(0, expiresAt - now);
  if (remaining <= 0) return "expired";
  const totalMinutes = Math.ceil(remaining / 60000);
  if (totalMinutes < 60) return `${totalMinutes}m left`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0 ? `${hours}h ${minutes}m left` : `${hours}h left`;
}
