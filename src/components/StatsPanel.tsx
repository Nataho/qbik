import { useState } from "react";
import { Link } from "react-router-dom";
import { AVERAGE_LABELS, CATEGORY_LABELS, PUZZLE_LABELS } from "../../shared/events";
import { formatStat } from "../../shared/time";
import type {
  AverageType,
  CurrentSessionDto,
  PersonalBestDto,
  Puzzle,
  SolveCategory,
  StatValue,
  StatsDto,
} from "../../shared/types";
import { ArrowRightIcon, CloseIcon, SettingsIcon } from "./icons";
import { CategoryIcon, Cube3D } from "./SessionVisuals";

interface StatsPanelProps {
  stats: StatsDto;
  solveCount: number;
  category: SolveCategory;
  puzzle: Puzzle;
  averageType: AverageType;
  session: CurrentSessionDto | null;
  personalBest: PersonalBestDto | null;
  pbInSession: boolean;
  onNewSession(): void;
  onEndSession(): void;
  onPhonePads(): void;
  padMode: boolean;
  padConnectedCount: number;
  inspectionEnabled: boolean;
  hideTimer: boolean;
  animationsEnabled: boolean;
  onInspectionChange(enabled: boolean): void;
  onHideTimerChange(hidden: boolean): void;
  onAnimationsChange(enabled: boolean): void;
  disabled?: boolean;
}

export function StatsPanel({
  stats,
  solveCount,
  category,
  puzzle,
  averageType,
  session,
  personalBest,
  pbInSession,
  onNewSession,
  onEndSession,
  onPhonePads,
  padMode,
  padConnectedCount,
  inspectionEnabled,
  hideTimer,
  animationsEnabled,
  onInspectionChange,
  onHideTimerChange,
  onAnimationsChange,
  disabled = false,
}: StatsPanelProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const rows: { key: string; label: string; value: StatValue }[] = [
    { key: "pb", label: "PB", value: personalBest?.bestMs ?? null },
    {
      key: "average",
      label: AVERAGE_LABELS[averageType],
      value: averageType === "ao5" ? stats.ao5 : stats.ao12,
    },
    { key: "sessionBest", label: "Best", value: stats.best },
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
          <h2>{session?.name ?? "No active session"}</h2>
        </div>
        <div className="stats-panel-tools">
          {session ? (
            <span className="panel-count">
              {solveCount} {solveCount === 1 ? "solve" : "solves"}
            </span>
          ) : null}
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
                aria-checked={animationsEnabled}
                className={`timer-setting-row${animationsEnabled ? " is-on" : ""}`}
                onClick={() => onAnimationsChange(!animationsEnabled)}
                disabled={disabled}
              >
                <span className="timer-setting-copy">
                  <strong>Animations</strong>
                  <small>Popups, slides, fades and transitions.</small>
                </span>
                <span className="timer-setting-switch" aria-hidden>
                  <span />
                </span>
              </button>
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

      {session ? (
        <div className="session-setup-status">
          <span className="session-status-dot" />
          <span>
            {CATEGORY_LABELS[category]} · {PUZZLE_LABELS[puzzle]} · {AVERAGE_LABELS[averageType]} · Active
          </span>
        </div>
      ) : (
        <p className="session-empty-hint">Start a session or continue a paused one.</p>
      )}
      <div className="session-setup-buttons">
        <button
          type="button"
          className="session-setup-button"
          onClick={onNewSession}
          disabled={disabled}
          title="Start a new session with a different category or cube"
        >
          <CategoryIcon category={category} size={20} />
          <span className="session-setup-button-copy">
            <small>Category</small>
            <strong>{CATEGORY_LABELS[category]}</strong>
          </span>
        </button>
        <button
          type="button"
          className="session-setup-button session-setup-button--cube"
          onClick={onNewSession}
          disabled={disabled}
          title="Start a new session with a different category or cube"
        >
          <Cube3D puzzle={puzzle} size="sm" />
          <span className="session-setup-button-copy">
            <small>Cube</small>
            <strong>{PUZZLE_LABELS[puzzle]}</strong>
          </span>
        </button>
      </div>

      <div className="session-controls">
        <button type="button" className="text-button" onClick={onNewSession} disabled={disabled}>
          {session ? "New session" : "Start session"}
        </button>
        {session ? (
          <button type="button" className="text-button text-button--muted" onClick={onEndSession} disabled={disabled}>
            End session
          </button>
        ) : null}
        <button
          type="button"
          className={`text-button${padMode ? " pad-link--active" : " text-button--muted"}`}
          onClick={onPhonePads}
          disabled={disabled}
        >
          {padMode ? `Pads ${padConnectedCount}/2` : "Phone pads"}
        </button>
      </div>

      <div className="stats-grid">
        {rows.map((row) => {
          const isDnf = row.value === "dnf";
          return (
            <div
              className={`stat-row${
                row.key === "pb"
                  ? pbInSession
                    ? " stat-row--pb"
                    : " stat-row--pb-muted"
                  : row.key === "sessionBest" && row.value !== null
                    ? " stat-row--session-best"
                    : ""
              }`}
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
