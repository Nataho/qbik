import { useEffect, useRef } from "react";
import { formatSolve, formatStat, formatDateTime, formatTime } from "../../shared/time";
import { trimmedAverage } from "../../shared/stats";
import { AVERAGE_LABELS, CATEGORY_LABELS, PUZZLE_LABELS } from "../../shared/events";
import type { RecordDelta, SessionSummaryDto, SolveDto } from "../../shared/types";
import { CategoryIcon, Cube3D } from "./SessionVisuals";
import { Spinner } from "./icons";

interface SessionDetailDialogProps {
  open: boolean;
  session: SessionSummaryDto | null;
  solves: SolveDto[];
  selectedId: string | null;
  loading: boolean;
  busy: boolean;
  recordDeltas?: RecordDelta[];
  onSelect(id: string): void;
  onContinue(): void;
  onClose(): void;
}

export function SessionDetailDialog({
  open,
  session,
  solves,
  selectedId,
  loading,
  busy,
  recordDeltas = [],
  onSelect,
  onContinue,
  onClose,
}: SessionDetailDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) {
      dialog.close();
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    }
  }, [open]);

  const selectedIndex = selectedId ? solves.findIndex((solve) => solve.id === selectedId) : -1;
  const selected = selectedIndex >= 0 ? solves[selectedIndex] ?? null : null;
  const atSolve = selectedIndex >= 0 ? solves.slice(0, selectedIndex + 1) : [];

  return (
    <dialog
      ref={dialogRef}
      className="modal session-detail-modal"
      aria-label={session ? `${session.name} session details` : "Session details"}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current && !busy) onClose();
      }}
    >
      {session ? (
        <div className="modal-card session-detail-card">
          <div className="session-detail-head">
            <div>
              <div className="eyebrow">
                {session.status} session · {AVERAGE_LABELS[session.averageType]}
              </div>
              <h2>{session.name}</h2>
              <div className="session-detail-event">
                <CategoryIcon category={session.category} size={15} />
                <span>{CATEGORY_LABELS[session.category]}</span>
                <Cube3D puzzle={session.puzzle} size="xs" spin={false} />
                <span>{PUZZLE_LABELS[session.puzzle]}</span>
              </div>
              <p>
                Started {formatDateTime(session.startedAt)}
                {session.endedAt !== null ? ` · Ended ${formatDateTime(session.endedAt)}` : ""}
              </p>
            </div>
            <div className="session-detail-head-actions">
              {session.status === "paused" ? (
                <button type="button" className="btn btn--accent" onClick={onContinue} disabled={busy}>
                  {busy ? "Continuing…" : "Continue session"}
                </button>
              ) : null}
              <button type="button" className="text-button text-button--muted" onClick={onClose}>
                Close
              </button>
            </div>
          </div>

          {recordDeltas.length > 0 ? (
            <div className="session-record-deltas" aria-live="polite">
              {recordDeltas.map((delta) => (
                <span
                  key={delta.label}
                  className={`record-delta record-delta--${delta.label.toLowerCase()}`}
                >
                  New {delta.label} <strong>−{formatTime(delta.deltaMs)}</strong> from the previous
                  record
                </span>
              ))}
            </div>
          ) : null}

          <div className="session-detail-summary">
            <div><span>Best</span><strong>{formatStat(session.bestMs)}</strong></div>
            <div>
              <span>Average</span>
              <strong>{formatStat(session.meanMs ?? (session.dnfCount > 0 ? "dnf" : null))}</strong>
            </div>
            <div><span>Ao5</span><strong>{formatStat(trimmedAverage(solves, 5))}</strong></div>
            <div><span>Ao12</span><strong>{formatStat(trimmedAverage(solves, 12))}</strong></div>
          </div>

          <div className="session-detail-body">
            <section className="session-detail-solves" aria-label="Session solves">
              <div className="session-detail-section-head">
                <h3>Solves</h3>
                <span>{session.solveCount}</span>
              </div>
              {loading ? (
                <div className="session-detail-loading"><Spinner /><span>Loading solves…</span></div>
              ) : solves.length === 0 ? (
                <p className="session-detail-empty">No solves in this session.</p>
              ) : (
                <div className="session-detail-list">
                  {solves.map((solve, index) => (
                    <button
                      type="button"
                      key={solve.id}
                      className={`session-detail-solve${selected?.id === solve.id ? " is-selected" : ""}`}
                      aria-pressed={selected?.id === solve.id}
                      onClick={() => onSelect(solve.id)}
                    >
                      <span>{index + 1}</span>
                      <strong>{formatSolve(solve)}</strong>
                      <small>{formatDateTime(solve.createdAt)}</small>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="session-detail-solve-view" aria-label="Selected solve">
              {selected ? (
                <>
                  <div className="session-detail-section-head">
                    <div>
                      <div className="eyebrow">Solve {selectedIndex + 1}</div>
                      <h3 className={`session-detail-time solve-time--${selected.penalty}`}>
                        {formatSolve(selected)}
                      </h3>
                    </div>
                    <span className="session-detail-date">{formatDateTime(selected.createdAt)}</span>
                  </div>
                  <div className="session-detail-ao">
                    <div><span>Ao5 at solve</span><strong>{formatStat(trimmedAverage(atSolve, 5))}</strong></div>
                    <div><span>Ao12 at solve</span><strong>{formatStat(trimmedAverage(atSolve, 12))}</strong></div>
                  </div>
                  <div className="session-detail-scramble">
                    <div className="eyebrow">Scramble</div>
                    <p>{selected.scramble}</p>
                  </div>
                </>
              ) : loading ? (
                <div className="session-detail-loading"><Spinner /><span>Loading solve details…</span></div>
              ) : (
                <p className="session-detail-empty">Select a solve to see its scramble, time and averages.</p>
              )}
            </section>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
