import { Link } from "react-router-dom";
import {
  CATEGORY_LABELS,
  PUZZLES,
  PUZZLE_LABELS,
  SOLVE_CATEGORIES,
} from "../../shared/events";
import { formatStat } from "../../shared/time";
import type {
  PersonalBestDto,
  Puzzle,
  SolveCategory,
  StatValue,
  StatsDto,
} from "../../shared/types";
import { ArrowRightIcon } from "./icons";

interface StatsPanelProps {
  stats: StatsDto;
  solveCount: number;
  category: SolveCategory;
  puzzle: Puzzle;
  personalBest: PersonalBestDto | null;
  onCategoryChange(category: SolveCategory): void;
  onPuzzleChange(puzzle: Puzzle): void;
  disabled?: boolean;
}

function personalMean(personalBest: PersonalBestDto | null): StatValue {
  if (!personalBest) return null;
  if (personalBest.meanMs !== null) return personalBest.meanMs;
  return personalBest.dnfCount > 0 ? "dnf" : null;
}

export function StatsPanel({
  stats,
  solveCount,
  category,
  puzzle,
  personalBest,
  onCategoryChange,
  onPuzzleChange,
  disabled = false,
}: StatsPanelProps) {
  const rows: { key: string; label: string; value: StatValue }[] = [
    { key: "pb", label: "PB", value: personalBest?.bestMs ?? null },
    { key: "bestAo5", label: "Best Ao5", value: stats.bestAo5 },
    { key: "bestAo12", label: "Best Ao12", value: stats.bestAo12 },
    { key: "sessionMean", label: "Session avg", value: stats.mean },
    { key: "allTimeMean", label: "All-time avg", value: personalMean(personalBest) },
    { key: "sessionBest", label: "Session best", value: stats.best },
  ];

  const dnfNote =
    stats.dnfCount > 0
      ? `${stats.dnfCount} DNF${stats.dnfCount === 1 ? "" : "s"} excluded from average`
      : "WCA trimmed averages";

  return (
    <section className="panel stats-panel" aria-label="Session statistics">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">Stats</div>
          <h2>
            {CATEGORY_LABELS[category]} · {PUZZLE_LABELS[puzzle]}
          </h2>
        </div>
        <span className="panel-count">
          {solveCount} {solveCount === 1 ? "solve" : "solves"}
        </span>
      </div>

      <div className="stats-controls">
        <label className="stats-control">
          <span>Category</span>
          <select
            value={category}
            onChange={(event) => onCategoryChange(event.target.value as SolveCategory)}
            disabled={disabled}
          >
            {SOLVE_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {CATEGORY_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="stats-control">
          <span>Cube</span>
          <select
            value={puzzle}
            onChange={(event) => onPuzzleChange(event.target.value as Puzzle)}
            disabled={disabled}
          >
            {PUZZLES.map((value) => (
              <option key={value} value={value}>
                {PUZZLE_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="stats-grid">
        {rows.map((row) => {
          const isDnf = row.value === "dnf";
          return (
            <div
              className={`stat-row${row.key === "pb" ? " stat-row--best" : ""}`}
              key={row.key}
            >
              <span className="stat-label">{row.label}</span>
              <span className={`stat-value${isDnf ? " stat-value--dnf" : ""}`}>
                {formatStat(row.value)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="panel-footer">
        <p className="panel-note">{dnfNote}</p>
        <div className="panel-links">
          <Link to="/history" className="panel-cta">
            History
            <ArrowRightIcon />
          </Link>
        </div>
      </div>
    </section>
  );
}
