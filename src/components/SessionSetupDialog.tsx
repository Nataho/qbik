import { useEffect, useRef, useState } from "react";
import {
  AVERAGE_LABELS,
  AVERAGE_TYPES,
  CATEGORY_LABELS,
  PUZZLES,
  PUZZLE_LABELS,
  SOLVE_CATEGORIES,
} from "../../shared/events";
import type { AverageType, Puzzle, SolveCategory } from "../../shared/types";
import { CategoryIcon, Cube3D } from "./SessionVisuals";

type View = "summary" | "category" | "cube" | "average";

interface SessionSetupDialogProps {
  open: boolean;
  busy?: boolean;
  initialCategory: SolveCategory;
  initialPuzzle: Puzzle;
  initialAverageType: AverageType;
  currentSessionName?: string;
  currentSolveCount?: number;
  onConfirm(category: SolveCategory, puzzle: Puzzle, averageType: AverageType): void;
  onCancel(): void;
}

export function SessionSetupDialog({
  open,
  busy = false,
  initialCategory,
  initialPuzzle,
  initialAverageType,
  currentSessionName,
  currentSolveCount = 0,
  onConfirm,
  onCancel,
}: SessionSetupDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<View>("summary");
  const [category, setCategory] = useState<SolveCategory>(initialCategory);
  const [puzzle, setPuzzle] = useState<Puzzle>(initialPuzzle);
  const [averageType, setAverageType] = useState<AverageType>(initialAverageType);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) {
      dialog.close();
      // Do not leave focus on the button that opened the dialog; Space belongs to the timer.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setCategory(initialCategory);
    setPuzzle(initialPuzzle);
    setAverageType(initialAverageType);
    setView("summary");
  }, [open, initialCategory, initialPuzzle, initialAverageType]);

  const heading =
    view === "summary"
      ? "Set up this session"
      : view === "category"
        ? "Choose a category"
        : view === "cube"
          ? "Choose a cube"
          : "Choose an average";
  const eyebrow =
    view === "summary"
      ? "New session"
      : view === "category"
        ? "Category"
        : view === "cube"
          ? "Cube"
          : "Average";

  return (
    <dialog
      ref={dialogRef}
      className="modal session-setup-modal"
      aria-label="Session setup"
      onCancel={(event) => {
        event.preventDefault();
        if (busy) return;
        if (view !== "summary") setView("summary");
        else onCancel();
      }}
      onClick={(event) => {
        if (event.target !== dialogRef.current || busy) return;
        if (view !== "summary") setView("summary");
        else onCancel();
      }}
    >
      <div className="modal-card session-setup-card">
        <div className="modal-top session-setup-top">
          <div>
            <div className="eyebrow">{eyebrow}</div>
            <h2>{heading}</h2>
          </div>
          {view !== "summary" ? (
            <button type="button" className="text-button" onClick={() => setView("summary")}>
              Back
            </button>
          ) : null}
        </div>

        <div className="modal-body">
          {view === "summary" ? (
            <>
              <p className="session-setup-lead">
                Choose the category, cube, and average for this session. They stay fixed until you
                switch sessions.
              </p>
              <div className="session-setup-tiles">
                <button
                  type="button"
                  className="session-setup-tile"
                  onClick={() => setView("category")}
                >
                  <span className="session-setup-tile-label">Category</span>
                  <span className="session-setup-tile-value">
                    <CategoryIcon category={category} size={38} />
                    <strong>{CATEGORY_LABELS[category]}</strong>
                  </span>
                  <span className="session-setup-tile-edit">Change</span>
                </button>
                <button
                  type="button"
                  className="session-setup-tile"
                  onClick={() => setView("cube")}
                >
                  <span className="session-setup-tile-label">Cube</span>
                  <span className="session-setup-tile-value">
                    <Cube3D puzzle={puzzle} size="md" />
                    <strong>{PUZZLE_LABELS[puzzle]}</strong>
                  </span>
                  <span className="session-setup-tile-edit">Change</span>
                </button>
                <button
                  type="button"
                  className="session-setup-tile"
                  onClick={() => setView("average")}
                >
                  <span className="session-setup-tile-label">Average</span>
                  <span className="session-setup-tile-value">
                    <span className="session-setup-average-mark">{AVERAGE_LABELS[averageType]}</span>
                    <strong>{AVERAGE_LABELS[averageType]}</strong>
                  </span>
                  <span className="session-setup-tile-edit">Change</span>
                </button>
              </div>
              {currentSessionName ? (
                <p className="modal-hint session-setup-note">
                  {currentSolveCount > 0
                    ? `${currentSessionName} will pause with its ${currentSolveCount} ${
                        currentSolveCount === 1 ? "solve" : "solves"
                      }. You can continue it later.`
                    : `${currentSessionName} is empty, so its setup will be replaced.`}
                </p>
              ) : null}
            </>
          ) : view === "category" ? (
            <div className="session-picker session-picker--categories">
              {SOLVE_CATEGORIES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`session-picker-option${option === category ? " is-selected" : ""}`}
                  aria-pressed={option === category}
                  onClick={() => {
                    setCategory(option);
                    setView("summary");
                  }}
                >
                  <CategoryIcon category={option} size={30} />
                  <strong>{CATEGORY_LABELS[option]}</strong>
                </button>
              ))}
            </div>
          ) : view === "cube" ? (
            <div className="session-picker session-picker--cubes">
              {PUZZLES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`session-picker-option session-picker-option--cube${
                    option === puzzle ? " is-selected" : ""
                  }`}
                  aria-pressed={option === puzzle}
                  onClick={() => {
                    setPuzzle(option);
                    setView("summary");
                  }}
                >
                  <Cube3D puzzle={option} size="md" />
                  <strong>{PUZZLE_LABELS[option]}</strong>
                </button>
              ))}
            </div>
          ) : (
            <div className="session-picker session-picker--averages">
              {AVERAGE_TYPES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`session-picker-option session-picker-option--average${
                    option === averageType ? " is-selected" : ""
                  }`}
                  aria-pressed={option === averageType}
                  onClick={() => {
                    setAverageType(option);
                    setView("summary");
                  }}
                >
                  <span className="session-setup-average-mark session-setup-average-mark--small">
                    {AVERAGE_LABELS[option]}
                  </span>
                  <strong>{AVERAGE_LABELS[option]}</strong>
                  <small>{option === "ao5" ? "Average of 5" : "Average of 12"}</small>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="modal-actions">
          {view === "summary" ? (
            <>
              <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={busy}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn--accent"
                onClick={() => onConfirm(category, puzzle, averageType)}
                disabled={busy}
              >
                {busy ? "Starting…" : "Start session"}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn--ghost" onClick={() => setView("summary")}>
              Back
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
