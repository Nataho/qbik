import { useEffect, useMemo, useRef } from "react";
import { CATEGORY_LABELS, PUZZLE_LABELS } from "../../shared/events";
import { computeSolveHighlights } from "../../shared/highlights";
import type { CurrentSessionDto, PersonalBestDto, SolveDto } from "../../shared/types";
import { formatDateTime, formatSolve } from "../../shared/time";
import { TrashIcon } from "./icons";

interface TimesPanelProps {
  session: CurrentSessionDto | null;
  solves: SolveDto[];
  personalBests: PersonalBestDto[] | null;
  selectedId: string | null;
  onSelect(id: string): void;
  onDelete(id: string): void;
  disabled?: boolean;
}

export function TimesPanel({
  session,
  solves,
  personalBests,
  selectedId,
  onSelect,
  onDelete,
  disabled = false,
}: TimesPanelProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);
  const highlights = useMemo(
    () => computeSolveHighlights(solves, personalBests),
    [solves, personalBests],
  );

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    list.scrollTop = list.scrollHeight;
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    if (pinnedRef.current) list.scrollTop = list.scrollHeight;
  }, [solves.length]);

  const handleScroll = () => {
    const list = listRef.current;
    if (!list) return;
    pinnedRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < 36;
  };

  return (
    <section className="panel times-panel" aria-label="Solve times">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">Times</div>
          <h2>{session?.name ?? "Session"}</h2>
        </div>
        <span className="panel-count">{solves.length}</span>
      </div>

      <div className="solve-list" ref={listRef} onScroll={handleScroll}>
        {solves.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-mark">0.00</span>
            <p>Your times will stack here, newest at the bottom.</p>
          </div>
        ) : (
          solves.map((solve, index) => {
            const selected = solve.id === selectedId;
            return (
              <div
                key={solve.id}
                className={`solve-row${selected ? " is-selected" : ""}${solve.penalty === "dnf" ? " is-dnf" : ""}`}
                role="button"
                tabIndex={0}
                aria-pressed={selected}
                onClick={() => onSelect(solve.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    event.stopPropagation();
                    onSelect(solve.id);
                  }
                }}
                title={`${formatDateTime(solve.createdAt)} · ${CATEGORY_LABELS[solve.category]} · ${PUZZLE_LABELS[solve.puzzle]} · ${solve.scramble}`}
              >
                <span className="solve-index">{index + 1}</span>
                <span
                  className={`solve-time solve-time--${solve.penalty}${
                    highlights[solve.id] === "pb"
                      ? " solve-time--pb"
                      : highlights[solve.id] === "session-best"
                        ? " solve-time--session-best"
                        : ""
                  }`}
                >
                  {formatSolve(solve)}
                </span>
                <span className="solve-tags">
                  <span className="tag tag--category">{CATEGORY_LABELS[solve.category]}</span>
                  <span className="tag tag--puzzle">{PUZZLE_LABELS[solve.puzzle]}</span>
                </span>
                <button
                  type="button"
                  className="solve-delete"
                  aria-label={`Delete solve ${index + 1}`}
                  disabled={disabled}
                  onClick={(event) => {
                    event.stopPropagation();
                    onDelete(solve.id);
                  }}
                >
                  <TrashIcon />
                </button>
              </div>
            );
          })
        )}
      </div>
      <div className="list-fade" aria-hidden="true" />
    </section>
  );
}
