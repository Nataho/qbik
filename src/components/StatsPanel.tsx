import { Link } from "react-router-dom";
import type { StatsDto } from "../../shared/types";
import { formatStat } from "../../shared/time";
import { ArrowRightIcon } from "./icons";

const ROWS = [
  { key: "ao5", label: "Ao5" },
  { key: "ao12", label: "Ao12" },
  { key: "mean", label: "Average" },
  { key: "best", label: "Best" },
  { key: "worst", label: "Worst" },
] as const;

export function StatsPanel({ stats, solveCount }: { stats: StatsDto; solveCount: number }) {
  const dnfNote =
    stats.dnfCount > 0
      ? `${stats.dnfCount} DNF${stats.dnfCount === 1 ? "" : "s"} excluded from average`
      : "WCA trimmed averages";

  return (
    <section className="panel stats-panel" aria-label="Session statistics">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">Stats</div>
          <h2>Session numbers</h2>
        </div>
        <span className="panel-count">{solveCount} solves</span>
      </div>

      <div className="stats-grid">
        {ROWS.map((row) => {
          const value = stats[row.key];
          const isDnf = value === "dnf";
          return (
            <div className={`stat-row${row.key === "best" ? " stat-row--best" : ""}`} key={row.key}>
              <span className="stat-label">{row.label}</span>
              <span className={`stat-value${isDnf ? " stat-value--dnf" : ""}`}>
                {formatStat(value)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="panel-footer">
        <p className="panel-note">{dnfNote}</p>
        <div className="panel-links">
          <Link to="/find" className="panel-cta panel-cta--yellow">
            Find
            <ArrowRightIcon />
          </Link>
          <Link to="/history" className="panel-cta">
            History
            <ArrowRightIcon />
          </Link>
        </div>
      </div>
    </section>
  );
}
