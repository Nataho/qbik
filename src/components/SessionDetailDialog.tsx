import { useEffect, useRef, useState } from "react";
import { formatSolve, formatStat, formatDateTime, formatTime } from "../../shared/time";
import { computeStats, trimmedAverage } from "../../shared/stats";
import { applyScramble } from "../../shared/cube";
import { AVERAGE_LABELS, CATEGORY_LABELS, PUZZLE_LABELS } from "../../shared/events";
import type { Penalty, RecordDelta, SessionSummaryDto, SolveDto } from "../../shared/types";
import { CubeNet } from "./CubeNet";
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
  cubeNames?: string[];
  onSelect(id: string | null): void;
  onContinue(): void;
  onClose(): void;
  onPenalty?(solveId: string, penalty: Penalty): Promise<void> | void;
  onCubeChange?(cubeName: string): Promise<void> | void;
}

export function SessionDetailDialog({
  open,
  session,
  solves,
  selectedId,
  loading,
  busy,
  recordDeltas = [],
  cubeNames = [],
  onSelect,
  onContinue,
  onClose,
  onPenalty,
  onCubeChange,
}: SessionDetailDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [penaltyBusy, setPenaltyBusy] = useState(false);
  const [cubeChoice, setCubeChoice] = useState("");
  const [addingCube, setAddingCube] = useState(false);
  const [newCubeName, setNewCubeName] = useState("");
  const [cubeBusy, setCubeBusy] = useState(false);

  useEffect(() => {
    setCubeChoice(session?.cubeName ?? "");
    setAddingCube(false);
    setNewCubeName("");
  }, [session?.id, session?.cubeName]);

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
  const stats = computeStats(solves);
  const averageWindow = session?.averageType === "ao12" ? 12 : 5;
  const averageLabel = AVERAGE_LABELS[session?.averageType ?? "ao5"];
  const chosenAverage = trimmedAverage(solves, averageWindow);
  const availableCubes = Array.from(
    new Set([...(cubeNames ?? []), ...(session?.cubeName ? [session.cubeName] : [])]),
  );
  const canEditCube = session?.status === "ended" && Boolean(onCubeChange);
  const saveCube = async (name: string) => {
    if (!onCubeChange || cubeBusy) return;
    setCubeBusy(true);
    try {
      await onCubeChange(name);
      setAddingCube(false);
      setNewCubeName("");
    } catch {
      // The parent shows the error toast.
    } finally {
      setCubeBusy(false);
    }
  };
  const canEditPenalty = session?.status === "ended" && Boolean(onPenalty);
  const setPenalty = (penalty: Penalty) => {
    if (!selected || !onPenalty || penaltyBusy) return;
    setPenaltyBusy(true);
    Promise.resolve(onPenalty(selected.id, selected.penalty === penalty ? "none" : penalty))
      .catch(() => {})
      .finally(() => setPenaltyBusy(false));
  };
  const bottomStats = selected
    ? [
        { label: "Best", value: stats.best },
        { label: "Worst", value: stats.worst },
        { label: averageLabel, value: chosenAverage },
      ]
    : [
        { label: "Best", value: stats.best },
        { label: "Worst", value: stats.worst },
        { label: "General avg", value: stats.mean },
      ];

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
              {canEditCube ? (
                <div className="session-cube-picker">
                  <label>
                    <span className="eyebrow">Cube used</span>
                    <select
                      value={cubeChoice}
                      disabled={cubeBusy}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (value === "__new__") {
                          setCubeChoice("__new__");
                          setAddingCube(true);
                          setNewCubeName("");
                          return;
                        }
                        setCubeChoice(value);
                        setAddingCube(false);
                        if (value !== (session.cubeName ?? "")) void saveCube(value);
                      }}
                    >
                      <option value="">No cube selected</option>
                      {availableCubes.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                      <option value="__new__">+ New cube…</option>
                    </select>
                  </label>
                  {addingCube ? (
                    <form
                      className="session-cube-new"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const name = newCubeName.trim();
                        if (name) void saveCube(name);
                      }}
                    >
                      <input
                        value={newCubeName}
                        onChange={(event) => setNewCubeName(event.target.value)}
                        placeholder="Cube name"
                        maxLength={60}
                        disabled={cubeBusy}
                        autoFocus
                      />
                      <button
                        type="submit"
                        className="btn btn--accent"
                        disabled={cubeBusy || !newCubeName.trim()}
                      >
                        {cubeBusy ? "Saving…" : "Add cube"}
                      </button>
                    </form>
                  ) : null}
                </div>
              ) : session.cubeName ? (
                <div className="session-cube-picker">
                  <span className="eyebrow">Cube used</span>
                  <span className="session-cube-current">{session.cubeName}</span>
                </div>
              ) : null}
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
                      onClick={() => onSelect(selected?.id === solve.id ? null : solve.id)}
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
              {loading ? (
                <div className="session-detail-loading"><Spinner /><span>Loading solve details…</span></div>
              ) : (
                <>
                  <div className="session-detail-hero">
                    <div className="eyebrow">
                      {selected ? `Solve ${selectedIndex + 1}` : averageLabel}
                    </div>
                    <div
                      className={`session-detail-hero-time${
                        selected ? ` solve-time--${selected.penalty}` : ""
                      }`}
                    >
                      {selected ? formatSolve(selected) : formatStat(chosenAverage)}
                    </div>
                    {selected ? (
                      <span className="session-detail-date">{formatDateTime(selected.createdAt)}</span>
                    ) : (
                      <span className="session-detail-date">Session {averageLabel}</span>
                    )}
                  </div>

                  <div className="session-detail-bottom-stats">
                    {bottomStats.map((item) => (
                      <div key={item.label}>
                        <span>{item.label}</span>
                        <strong>{formatStat(item.value)}</strong>
                      </div>
                    ))}
                  </div>

                  {selected && canEditPenalty ? (
                    <div className="session-detail-penalties" aria-label="Solve penalty">
                      <button
                        type="button"
                        className={`solve-penalty solve-penalty--plus2${
                          selected.penalty === "plus2" ? " is-active" : ""
                        }`}
                        aria-pressed={selected.penalty === "plus2"}
                        disabled={penaltyBusy}
                        onClick={() => setPenalty("plus2")}
                      >
                        +2
                      </button>
                      <button
                        type="button"
                        className={`solve-penalty solve-penalty--dnf${
                          selected.penalty === "dnf" ? " is-active" : ""
                        }`}
                        aria-pressed={selected.penalty === "dnf"}
                        disabled={penaltyBusy}
                        onClick={() => setPenalty("dnf")}
                      >
                        DNF
                      </button>
                    </div>
                  ) : null}

                  {selected ? (
                    <div className="session-detail-scramble">
                      <div className="session-detail-scramble-copy">
                        <div className="eyebrow">Scramble</div>
                        <p>{selected.scramble}</p>
                      </div>
                      <div className="session-detail-scramble-net">
                        {selected.puzzle === "3x3" ? (
                          <CubeNet facelets={applyScramble(selected.scramble)} />
                        ) : (
                          <Cube3D puzzle={selected.puzzle} size="lg" />
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="session-detail-empty">
                      Select a solve to see its time and scramble.
                    </p>
                  )}
                </>
              )}
            </section>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
