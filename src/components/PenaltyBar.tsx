import type { Penalty, SolveDto } from "../../shared/types";
import { formatSolve } from "../../shared/time";
import { ResetIcon } from "./icons";

interface PenaltyBarProps {
  selected: SolveDto | null;
  selectedIndex: number | null;
  onPenalty(penalty: Penalty): void;
  onReset(): void;
  disabled: boolean;
  running: boolean;
}

export function PenaltyBar({
  selected,
  selectedIndex,
  onPenalty,
  onReset,
  disabled,
  running,
}: PenaltyBarProps) {
  const hasSelection = Boolean(selected);
  const isDnf = selected?.penalty === "dnf";
  const isPlus2 = selected?.penalty === "plus2";

  return (
    <div className="penalty-bar">
      <div className="penalty-context">
        {selected ? (
          <>
            <span className="penalty-context-label">
              Solve {selectedIndex ?? "—"} selected
            </span>
            <span className="penalty-context-time">{formatSolve(selected)}</span>
          </>
        ) : (
          <span className="penalty-context-label">No solve selected</span>
        )}
      </div>

      <div className="penalty-actions">
        <button
          type="button"
          className={`penalty-button penalty-button--plus2${isPlus2 ? " is-active" : ""}`}
          disabled={!hasSelection || disabled}
          aria-pressed={isPlus2}
          onClick={() => onPenalty(isPlus2 ? "none" : "plus2")}
        >
          +2
        </button>
        <button
          type="button"
          className={`penalty-button penalty-button--dnf${isDnf ? " is-active" : ""}`}
          disabled={!hasSelection || disabled}
          aria-pressed={isDnf}
          onClick={() => onPenalty(isDnf ? "none" : "dnf")}
        >
          DNF
        </button>
      </div>

      <div className="penalty-end">
        <button
          type="button"
          className="reset-button"
          onClick={onReset}
          disabled={disabled || running || !hasSelection}
          title={running ? "Stop the timer before starting a new session" : "Start a new session"}
        >
          <ResetIcon />
          <span>Reset session</span>
        </button>
      </div>
    </div>
  );
}
