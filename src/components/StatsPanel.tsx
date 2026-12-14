import { useState } from "react";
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
import { ArrowRightIcon, CloseIcon, SettingsIcon } from "./icons";

interface StatsPanelProps {
  stats: StatsDto;
  solveCount: number;
  category: SolveCategory;
  puzzle: Puzzle;
  personalBest: PersonalBestDto | null;
  onCategoryChange(category: SolveCategory): void;
  onPuzzleChange(puzzle: Puzzle): void;
  inspectionEnabled: boolean;
  hideTimer: boolean;
  onInspectionChange(enabled: boolean): void;
  onHideTimerChange(hidden: boolean): void;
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
  inspectionEnabled,
  hideTimer,
  onInspectionChange,
  onHideTimerChange,
  disabled = false,
}: StatsPanelProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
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
        <div className="stats-panel-tools">
          <span className="panel-count">
            {solveCount} {solveCount === 1 ? "solve" : "solves"}
          </span>
          <button
            type="button"
            className="icon-button stats-settings-button"
            aria-label="Timer settings"
            aria-expanded={settingsOpen}
            disabled={disabled}
            onClick={() => setSettingsOpen((current) => !current)}
          >
            <SettingsIcon />
          </button>
          {settingsOpen ? (
            <div className="timer-settings-popover" role="dialog" aria-label="Timer settings">
              <div className="timer-settings-popover-head">
                <span>Timer settings</span>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Close timer settings"
                  onClick={() => setSettingsOpen(false)}
                >
                  <CloseIcon />
                </button>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={inspectionEnabled}
                className={`timer-setting-row${inspectionEnabled ? " is-on" : ""}`}
                onClick={() => onInspectionChange(!inspectionEnabled)}
                disabled={disabled}
              >
                <span className="timer-setting-copy">
                  <strong>15s inspection</strong>
                  <small>
                    Speedsolve, Random and One hand. Blindfolded starts directly.
                  </small>
                </span>
                <span className="timer-setting-switch" aria-hidden>
                  <span />
                </span>
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={hideTimer}
                className={`timer-setting-row${hideTimer ? " is-on" : ""}`}
                onClick={() => onHideTimerChange(!hideTimer)}
                disabled={disabled}
              >
                <span className="timer-setting-copy">
                  <strong>Hide timer</strong>
                  <small>Hide the running time until you stop.</small>
                </span>
                <span className="timer-setting-switch" aria-hidden>
                  <span />
                </span>
              </button>
            </div>
          ) : null}
        </div>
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
